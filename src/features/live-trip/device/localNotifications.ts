// SDK 58's barrel also starts remote token registration in Expo Go.
// Keep local-only entry points together so they can be checked when upgrading Expo.
export { setNotificationHandler } from 'expo-notifications/build/NotificationsHandler'
export { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types'
export { SchedulableTriggerInputTypes } from 'expo-notifications/build/Notifications.types'
export { setNotificationChannelAsync } from 'expo-notifications/build/setNotificationChannelAsync'
export {
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-notifications/build/NotificationPermissions'
export { getAllScheduledNotificationsAsync } from 'expo-notifications/build/getAllScheduledNotificationsAsync'
export { cancelScheduledNotificationAsync } from 'expo-notifications/build/cancelScheduledNotificationAsync'
export { scheduleNotificationAsync } from 'expo-notifications/build/scheduleNotificationAsync'
