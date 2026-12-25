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
    writeFileSync(file, '{"sensitive":')
    assert.throws(() => configure({ config }), /^Error: Cannot read GOOGLE_SERVICES_JSON as valid JSON\.$/)
    writeFileSync(file, '{"type":"service_account"}')
    assert.throws(() => configure({ config }), /service account/)
    const client = { client_info: { android_client_info: { package_name: config.android.package },
      mobilesdk_app_id: '1:123:android:abc' } }
    const services = { project_info: { project_number: '123', project_id: 'test' }, client: [client] }
    writeFileSync(file, JSON.stringify(services))
    assert.throws(() => configure({ config }), /API key/)
    client.api_key = [{ current_key: 'fixture' }]
    services.project_info.project_number = '456'
    writeFileSync(file, JSON.stringify(services))
    assert.throws(() => configure({ config }), /inconsistent/)
    services.project_info.project_number = '123'
    writeFileSync(file, JSON.stringify(services))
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
