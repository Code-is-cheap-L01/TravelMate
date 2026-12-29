import { Platform } from 'react-native'
import { isRunningInExpoGo } from 'expo'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { setMonitoringSink } from './metrics'

const key = 'travelmate_monitoring_consent_v1'
let enabled = false
let available = false
let pending: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
export const monitoringState = () => ({ enabled, available })
export const subscribeMonitoring = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
function notify() { listeners.forEach(fn => fn()) }

async function configure(value: boolean) {
  // Require only on configured native Android builds. Web and Expo Go keep working.
  if (Platform.OS !== 'android' || isRunningInExpoGo() || Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    !Constants.expoConfig?.extra?.firebaseMonitoring) return
  const analytics = require('@react-native-firebase/analytics') as typeof import('@react-native-firebase/analytics')
  const crashes = require('@react-native-firebase/crashlytics') as typeof import('@react-native-firebase/crashlytics')
  const a = analytics.getAnalytics()
  const c = crashes.getCrashlytics()
  available = true
  enabled = false
  setMonitoringSink()
  // Disable before enabling either SDK. Failed initialization stays closed.
  await analytics.setAnalyticsCollectionEnabled(a, false)
  await crashes.setCrashlyticsCollectionEnabled(c, false)
  await analytics.setConsent(a, { analytics_storage: value, ad_storage: false,
    ad_user_data: false, ad_personalization: false })
  if (!value) {
    await analytics.resetAnalyticsData(a)
    await crashes.deleteUnsentReports(c)
  } else {
    try {
      await analytics.setAnalyticsCollectionEnabled(a, true)
      await crashes.setCrashlyticsCollectionEnabled(c, true)
      enabled = true
      setMonitoringSink({
        event: async (name, props) => { await analytics.logEvent(a, name, props) },
        error: code => crashes.recordError(c, new Error(code)),
      })
    } catch (error) {
      await analytics.setAnalyticsCollectionEnabled(a, false)
      await crashes.setCrashlyticsCollectionEnabled(c, false)
      throw error
    }
  }
}
export function initializeMonitoring() {
  pending = pending.then(async () => {
    if (Platform.OS !== 'android') return
    await configure(await SecureStore.getItemAsync(key) === 'yes')
  }).catch(() => { available = enabled = false; setMonitoringSink() }).finally(notify)
  return pending
}
export function setMonitoringConsent(value: boolean) {
  // Stop events immediately on opt-out, including while SDK operations are queued.
  if (!value) { enabled = false; setMonitoringSink(); notify() }
  const operation = pending.then(async () => {
    await SecureStore.setItemAsync(key, value ? 'yes' : 'no')
    await configure(value)
  }).finally(notify)
  pending = operation.catch(() => { enabled = false; setMonitoringSink(); notify() })
  return operation
}
