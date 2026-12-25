const fs = require('node:fs')

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json'
  const configured = fs.existsSync(file)
  if (process.env.REQUIRE_FIREBASE_MONITORING === '1' && !configured) {
    throw new Error('Missing GOOGLE_SERVICES_JSON. Supply the Firebase Android configuration before building the monitored APK.')
  }
  if (!configured) return { ...config, extra: { ...config.extra, firebaseMonitoring: false } }
  let services
  try {
    services = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    // Parser errors can include fragments of the input.
    throw new Error('Cannot read GOOGLE_SERVICES_JSON as valid JSON.')
  }
  if (services?.private_key || services?.type === 'service_account') {
    throw new Error('Use Android google-services.json, never a service account.')
  }
  const client = Array.isArray(services?.client) && services.client.find(
    c => c?.client_info?.android_client_info?.package_name === config.android.package)
  if (!client) {
    throw new Error('Firebase Android package must match ' + config.android.package)
  }
  const project = services.project_info
  const appId = client.client_info.mobilesdk_app_id
  if (!project?.project_id?.trim?.() || !/^\d+$/.test(project.project_number) ||
      !/^1:\d+:android:[a-f0-9]+$/i.test(appId) || appId.split(':')[1] !== String(project.project_number) ||
      !Array.isArray(client.api_key) || !client.api_key.some(key => key?.current_key?.trim?.())) {
    throw new Error('Incomplete or inconsistent Firebase project, Android app ID or API key.')
  }
  return {
    ...config,
    android: { ...config.android, googleServicesFile: file },
    plugins: [...config.plugins, '@react-native-firebase/app', '@react-native-firebase/crashlytics'],
    extra: { ...config.extra, firebaseMonitoring: true },
  }
}
