import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const json = file => JSON.parse(readFileSync(file, 'utf8'))
const { expo } = json('app.json')
const { build } = json('eas.json')
const pkg = json('package.json')
for (const path of [pkg.main, 'src/App.tsx', 'src/features', 'src/features/live-trip/map/map.html']) {
  assert.ok(existsSync(path), 'Missing ' + path)
}
assert.equal(expo.version, pkg.version)
assert.ok(expo.android.package && Number.isInteger(expo.android.versionCode))
if (process.env.GITHUB_REF_TYPE === 'tag') {
  assert.equal(process.env.GITHUB_REF_NAME, 'v' + expo.version, 'Tag must match app.json')
}
for (const name of ['preview', 'production']) {
  assert.equal(build[name].android.buildType, 'apk')
  assert.equal(build[name].env.EXPO_PUBLIC_API_BASE_URL, expo.extra.apiBaseUrl)
}
const url = new URL(expo.extra.apiBaseUrl)
assert.equal(url.protocol, 'https:')
assert.equal(url.pathname, '/v1')
const project = expo.extra.eas?.projectId
if (process.argv.includes('--ci')) {
  assert.ok(project, 'Link the Expo project using eas init and commit app.json before CI')
} else if (!project) console.warn('EAS project not linked yet. Run eas init before cloud builds.')
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const response = await fetch(url.href + '/health', { signal: AbortSignal.timeout(30000) })
    assert.equal(response.status, 200)
    const data = await response.json()
    assert.equal(data.service, 'travelmate-backend')
    assert.equal(data.status, 'ok')
    assert.equal(data.database, 'connected')
    console.log('TravelMate Android', expo.version, url.origin, 'database connected')
    break
  } catch (error) {
    if (attempt === 3) throw error
    await new Promise(resolve => setTimeout(resolve, 5000))
  }
}
