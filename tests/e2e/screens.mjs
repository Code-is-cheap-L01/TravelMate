import { chromium } from 'playwright-core'
import path from 'node:path'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 1,
  })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => console.error(e.message))
  const root = path.resolve('dist')
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === 'https://tile.openstreetmap.org') return route.continue()
    const file = path.resolve(
      root,
      '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname),
    )
    if (url.origin !== 'http://localhost' || !file.startsWith(root + path.sep)) return route.abort()
    await route.fulfill({ path: file })
  })
  const output = 'assets/screenshots/live-trip'
  const capture = process.argv.includes('--screenshots')
  if (capture) await mkdir(output, { recursive: true })
  const click = (text) => page.getByText(text, { exact: true }).first().click()
  const map = page.frameLocator('iframe')
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    if (await page.locator('iframe').count()) {
      await map.locator('.leaflet-container').waitFor()
      await page
        .frames()
        .find((f) => f.parentFrame() === page.mainFrame())
        .waitForFunction(
          () => {
            const tiles = Array.from(document.querySelectorAll('.leaflet-tile'))
            return tiles.length > 0 && tiles.every((img) => img.complete && img.naturalWidth > 0)
          },
          null,
          { timeout: 20000 },
        )
    }
    if (capture) await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' })
  }
  await page.goto('http://localhost/')
  await click('Trực tiếp')
  await page.getByText('Để sau').waitFor()
  await shot('permission')
  await click('Để sau')
  await page.getByText('Để sau').waitFor({ state: 'hidden' })
  await shot('map')
  await map.locator('path.road-route').waitFor()
  await page.getByText(/15,8 km.*18 phút/).waitFor()
  if ((await map.locator('.trip-stop').count()) !== 4) throw Error('Missing stops')
  await map.locator('.trip-stop').nth(1).click()
  await click('Đóng')
  await map.locator('.leaflet-control-zoom-in').click()
  await map.getByText('Toàn tuyến').click()
  await click('Hoàn thành chặng')
  await page.getByPlaceholder('Số tiền (VND)').fill('75000')
  await shot('expense')
  await click('Lưu bản nháp')
  await page.getByText(/Đã lưu bản nháp/).waitFor()
  await page.reload()
  await click('Trực tiếp')
  await click('Bắt đầu chặng')
  await click('Lịch trình')
  await page.getByText(/10:30.*Hiện tại/).waitFor()
  await shot('timeline')
  await page.context().setGeolocation({ latitude: 11.9464, longitude: 108.4805, accuracy: 8 })
  await page.context().grantPermissions(['geolocation'])
  await page.reload()
  await click('Trực tiếp')
  await page.getByText(/Bạn đã đến gần/).waitFor()
  await shot('arrival')
  await map.getByText('Vị trí tôi').click()
  await map.getByText('Toàn tuyến').click()
  await page.context().setGeolocation({ latitude: 11.94, longitude: 108.48, accuracy: 8 })
  await page
    .getByText(/Bạn đã rời/)
    .waitFor({ timeout: 20000 })
    .catch(async (e) => {
      console.log(await page.locator('body').innerText())
      throw e
    })
  await shot('exit')
  await click('Tổng quan')
  await click('Hoàn thành chặng')
  await page.getByPlaceholder('Số tiền (VND)').fill('125000')
  await click('Lưu bản nháp')
  await click('Bắt đầu chặng')
  await click('Hoàn thành chặng')
  await click('Để sau')
  await click('Bắt đầu chặng')
  await click('Hoàn thành chặng')
  await page.getByPlaceholder('Số tiền (VND)').fill('50000')
  await click('Lưu bản nháp')
  await page.getByText('250.000 ₫', { exact: true }).waitFor()
  if (await page.getByText(/Đang tìm vị trí|GPS đang bật|Bật định vị/).count())
    throw Error('GPS still visible')
  await shot('summary')
  await page.getByRole('button', { name: 'Thêm chi phí tại Crazy House' }).click()
  await page.getByPlaceholder('Số tiền (VND)').fill('20000')
  await click('Lưu bản nháp')
  await page.reload()
  await click('Trực tiếp')
  await page.getByText('270.000 ₫', { exact: true }).waitFor()
  await click('Quay lại trang chủ')
  await page.getByText('Trang chủ', { exact: true }).waitFor()
  await shot('home')
  await click('Xem lại tổng kết')
  await page.getByText('Chi phí từng điểm dừng').waitFor()
  await click('Quay lại trang chủ')
  await click('Đặt lại lịch trình mẫu')
  await click('Đặt lại')
  await page.getByText('Hoàn thành chặng', { exact: true }).waitFor()
  console.log('Web smoke test passed')
} finally {
  await browser.close()
}
