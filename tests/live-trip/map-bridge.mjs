import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { sample } from '../../src/features/live-trip/model.ts'

// Exercise the same HTML and message interface used by Android, without Expo DOM.
const { html } = JSON.parse(await readFile('src/features/live-trip/map/map.generated.json', 'utf8'))
assert.ok(!html.includes('url(images/'))
assert.ok(!html.includes('$$EXPO_DOM_HOST_OS'))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 350, height: 330 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.setContent(html)
  const points = sample().map(({ id, name, position, location }) => ({
    id,
    name,
    position,
    lat: location.latitude,
    lng: location.longitude,
  }))
  await page.evaluate((points) => {
    window.ReactNativeWebView = { postMessage: (id) => (window.lastStop = id) }
    window.updateTrip({ points, position: null })
  }, points)
  await page.locator('#retry').waitFor({ timeout: 4000 })
  assert.equal(await page.locator('.trip-stop').count(), 4)
  await page.locator('.trip-stop').nth(1).tap()
  assert.equal(await page.evaluate(() => window.lastStop), points[1].id)
  await page.evaluate((points) => window.updateTrip({ points, position: [11.94, 108.44] }), points)
  await page.locator('#locate').tap()
  await page.locator('#fit').tap()
  assert.deepEqual(errors, [])
  console.log('Map page, mock WebView messages, GPS updates and offline fallback passed')
} finally {
  await browser.close()
}
