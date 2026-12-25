import Storage from 'expo-sqlite/kv-store'
import * as Location from 'expo-location'
import * as Notifications from './localNotifications'
import * as Tasks from 'expo-task-manager'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import { AppState, Linking } from 'react-native'
import { checkAccess, reminders, valid, transition, type Stop } from '../model'

export const read = (key: string) => Storage.getItemSync('live:' + key)
export const write = (key: string, value: string) => Storage.setItemSync('live:' + key, value)
export const access = (ask = false) =>
  checkAccess(
    {
      read: Location.getForegroundPermissionsAsync,
      request: Location.requestForegroundPermissionsAsync,
      enabled: Location.hasServicesEnabledAsync,
    },
    ask,
  )
export const settings = (gps: boolean) =>
  gps ? Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS') : Linking.openSettings()
export const watch = (
  onFix: (c: Location.LocationObjectCoords) => void,
  onError: (terminal: boolean) => void,
) =>
  Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000, mayShowUserSettingsDialog: false },
    (fix) => {
      if (Date.now() - fix.timestamp < 60000) onFix(fix.coords)
    },
    () => onError(false),
  )

const channel = 'live-trip'
const task = 'travelmate-live-stop'
export const nativeBuild = Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})
export async function allowAlerts() {
  await Notifications.setNotificationChannelAsync(channel, {
    name: 'Lịch trình',
    importance: Notifications.AndroidImportance.HIGH,
  })
  return (await Notifications.requestPermissionsAsync()).granted
}
export async function schedule(stops: Stop[], enabled: boolean) {
  const pending = await Notifications.getAllScheduledNotificationsAsync()
  for (const n of pending)
    if (n.identifier.startsWith('live-'))
      await Notifications.cancelScheduledNotificationAsync(n.identifier)
  if (!enabled) return
  if (!(await Notifications.getPermissionsAsync()).granted) throw Error('notifications')
  for (const r of reminders(stops, Date.now())) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.name, body: 'Còn 10 phút nữa đến giờ dự kiến.' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.date,
        channelId: channel,
      },
    })
  }
}
export async function allowBackground() {
  return nativeBuild && (await Location.requestBackgroundPermissionsAsync()).granted
}
Tasks.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
  task,
  async ({ data, error }) => {
    if (error || !data || AppState.currentState === 'active') return
    const id = data.region.identifier
    if (!id || id !== read('registered')) return
    const before = read('zone:' + id)
    const enter = data.eventType === Location.GeofencingEventType.Enter
    const zone = transition(before, enter)
    if (!zone) return
    write('zone:' + id, zone)
    if (read('alerts') === 'true' && (await Notifications.getPermissionsAsync()).granted) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: read('place') ?? 'TravelMate',
          body: enter
            ? 'Bạn đã đến gần điểm dừng. Xác nhận khi an toàn.'
            : 'Bạn vừa rời điểm dừng. Có chi phí cần ghi lại không?',
        },
        trigger: { channelId: channel },
      })
    }
  },
)
export async function register(stop?: Stop) {
  if (!nativeBuild) return
  if (!stop && !read('registered')) return
  write('registered', '')
  if (!stop || !valid(stop.location)) {
    if (await Location.hasStartedGeofencingAsync(task)) await Location.stopGeofencingAsync(task)
    return
  }
  if (!(await Location.getBackgroundPermissionsAsync()).granted) throw Error('permission')
  write('place', stop.name)
  write('registered', stop.id)
  await Location.startGeofencingAsync(task, [
    { identifier: stop.id, ...stop.location, radius: 120, notifyOnEnter: true, notifyOnExit: true },
  ])
}
