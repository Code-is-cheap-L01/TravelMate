const fs = require('node:fs')

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json'
  const configured = fs.existsSync(file)
  if (process.env.REQUIRE_FIREBASE_MONITORING === '1' && !configured) {
    throw new Error('Missing GOOGLE_SERVICES_JSON. Supply the Firebase Android configuration before building the monitored APK.')
  }
  if (!configured) return { ...config, extra: { ...config.extra, firebaseMonitoring: false } }
  const services = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!services.client?.some(c => c.client_info?.android_client_info?.package_name === config.android.package)) {
    throw new Error('Firebase Android package must match ' + config.android.package)
  }
  return {
    ...config,
    android: { ...config.android, googleServicesFile: file },
    plugins: [...config.plugins, '@react-native-firebase/app', '@react-native-firebase/crashlytics'],
    extra: { ...config.extra, firebaseMonitoring: true },
  }
}
