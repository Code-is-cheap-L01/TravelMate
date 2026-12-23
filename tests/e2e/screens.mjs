import path from 'node:path'

export async function capture(page, name) {
  if (process.argv.includes('--screenshots')) {
    await page.screenshot({ path: path.join('assets', 'screenshots', 'account-' + name + '.png'), animations: 'disabled' })
  }
}

export async function assertTabsFit(page) {
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 320, height: 700 })
  await page.evaluate(() => document.fonts.ready)
  for (const label of ['Trang chủ', 'Chuyến đi', 'Chi phí', 'Hồ sơ']) {
    const element = page.getByText(label, { exact: true }).filter({ visible: true }).last()
    const fits = await element.evaluate(node => {
      const rect = node.getBoundingClientRect()
      return rect.left >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight &&
        rect.height >= parseFloat(getComputedStyle(node).lineHeight) && node.scrollWidth <= node.clientWidth
    })
    if (!fits) throw Error('Clipped label at 320px: ' + label)
  }
  await page.setViewportSize(viewport)
}

export async function checkMap(page) {
  const map = page.frameLocator('iframe')
  await map.locator('.trip-stop').first().waitFor()
  await map.locator('.leaflet-control-zoom-in').click()
  await map.getByText('Toàn tuyến').click()
  await capture(page, 'map')
  await page.context().setGeolocation({ latitude: 16.061, longitude: 108.22, accuracy: 8 })
  await page.context().grantPermissions(['geolocation'])
  await page.getByText(/Chọn thủ công.*Bật định vị/).click()
  await page.getByText('Mở cài đặt định vị').click()
  await page.getByText(/Bạn đã đến gần/).waitFor({ timeout: 15000 })
  await capture(page, 'arrival')
  await page.context().setGeolocation({ latitude: 16.07, longitude: 108.22, accuracy: 8 })
  await page.getByText(/Bạn đã rời/).waitFor({ timeout: 20000 })
  await capture(page, 'exit')
  await page.getByRole('tab', { name: 'Lịch trình', exact: true }).click()
  await capture(page, 'timeline')
  await page.getByRole('tab', { name: 'Tổng quan', exact: true }).click()
}
