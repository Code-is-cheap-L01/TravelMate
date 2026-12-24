import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(import.meta.url)
const configure = require('../../app.config.js')
const config = require('../../app.json').expo

test('release requires Firebase file, validates Android package and attaches native plugins', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm-monitoring-'))
  const file = join(dir, 'services.json')
  const before = { file: process.env.GOOGLE_SERVICES_JSON, required: process.env.REQUIRE_FIREBASE_MONITORING }
  try {
    process.env.GOOGLE_SERVICES_JSON = file
    delete process.env.REQUIRE_FIREBASE_MONITORING
    assert.equal(configure({ config }).extra.firebaseMonitoring, false)
    process.env.REQUIRE_FIREBASE_MONITORING = '1'
    assert.throws(() => configure({ config }), /Missing GOOGLE_SERVICES_JSON/)
    writeFileSync(file, JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: 'wrong' } } }] }))
    assert.throws(() => configure({ config }), /Firebase Android package/)
    writeFileSync(file, JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: config.android.package } } }] }))
    const result = configure({ config })
    assert.equal(result.extra.firebaseMonitoring, true)
    assert.equal(result.android.googleServicesFile, file)
    assert.ok(result.plugins.includes('@react-native-firebase/crashlytics'))
    assert.ok(result.plugins.includes('@react-native-firebase/app'))
  } finally {
    if (before.file === undefined) delete process.env.GOOGLE_SERVICES_JSON
    else process.env.GOOGLE_SERVICES_JSON = before.file
    if (before.required === undefined) delete process.env.REQUIRE_FIREBASE_MONITORING
    else process.env.REQUIRE_FIREBASE_MONITORING = before.required
    try { unlinkSync(file) } catch {}
    rmdirSync(dir)
  }
})
