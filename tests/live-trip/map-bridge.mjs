import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { sample } from '../fixtures/legacy/itinerary.ts'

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
  const vectorRequests = []
  await page.route('https://tiles.openfreemap.org/**', (route) => {
    vectorRequests.push(route.request().url())
    return route.abort()
  })
  await page.evaluate(() => {
    window.ReactNativeWebView = { postMessage: (msg) => (window.lastStop = msg) }
  })
  await page.setContent(html)
  assert.equal(await page.evaluate(() => window.lastStop), 'map-ready')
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
  await page.locator('#retry').waitFor()
  if (await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    assert.deepEqual(vectorRequests, ['https://tiles.openfreemap.org/styles/liberty'])
  }
  assert.equal(await page.locator('.trip-stop').count(), 4)
  await page.locator('.trip-stop').nth(1).tap()
  assert.equal(await page.evaluate(() => window.lastStop), points[1].id)
  await page.evaluate((points) => window.updateTrip({ points, position: [11.94, 108.44] }), points)
  await page.locator('#locate').tap()
  await page.locator('#fit').tap()
  await page.unroute('https://tile.openstreetmap.org/**')
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }))
  await page.locator('#retry').tap()
  await page.locator('.leaflet-tile-loaded').first().waitFor()
  await page.locator('#retry').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.leaflet-gl-layer').count(), 0)
  assert.equal(await page.locator('.trip-stop').count(), 4)
  await page.evaluate(() => window.updateTrip({ points: [], pin: [16, 108], picking: true }))
  await page.locator('#map').tap({ position: { x: 110, y: 170 } })
  const pin = JSON.parse(await page.evaluate(() => window.lastStop))
  assert.ok(Math.abs(pin.latitude - 16) < 0.1 && Math.abs(pin.longitude - 108) < 0.1)
  assert.deepEqual(errors, [])
  console.log('Map page, mock WebView messages, GPS updates and offline fallback passed')
} finally {
  await browser.close()
}
