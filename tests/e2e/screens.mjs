import path from 'node:path'

export async function capture(page, name) {
  if (process.env.TM_PILOT_DIR && ['home-empty', 'trip-empty', 'home', 'itinerary', 'day-two',
    'member-home', 'conflict', 'multiple', 'finished', 'home-offline', 'no-cache'].includes(name)) {
    const viewport = page.viewportSize()
    const widths = ['home', 'itinerary'].includes(name) ? [320, 375, 430] : [viewport.width]
    try {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 812 })
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(350)
        // Start at the top even if a previous interaction scrolled the current tab.
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
          for (const element of document.querySelectorAll('div')) {
            if (element.scrollTop && element.getBoundingClientRect().width) element.scrollTop = 0
          }
        })
        await page.screenshot({ path: path.join(process.env.TM_PILOT_DIR, name + '-' + width + '.png'), animations: 'disabled' })
      }
    } finally {
      await page.setViewportSize(viewport)
    }
  }
  if (process.argv.includes('--screenshots') ||
    (process.argv.includes('--auth-screenshots') && /^(auth-|login|settings$|profile$|logout$|rename$)/.test(name))) {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(350)
    const folder = process.env.TM_CAPTURE_DIR || path.join('assets', 'screenshots', 'step-9')
    await page.screenshot({ path: path.join(folder, name + '.png'), animations: 'disabled' })
  }
}

export async function assertTabsFit(page) {
  const viewport = page.viewportSize()
  for (const width of [320, 375, 412]) {
    await page.setViewportSize({ width, height: 700 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    for (const label of ['Trang chủ', 'Chuyến đi', 'Chi phí', 'Hồ sơ']) {
      const element = page.getByText(label, { exact: true }).filter({ visible: true }).last()
      const fits = await element.evaluate(node => {
        const rect = node.getBoundingClientRect()
        return rect.left >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight &&
          rect.height >= parseFloat(getComputedStyle(node).lineHeight) && node.scrollWidth <= node.clientWidth
      })
      if (!fits) throw Error('Clipped label at ' + width + 'px: ' + label)
    }
  }
  await page.setViewportSize(viewport)
}

export async function checkMap(page) {
  const map = page.frameLocator('iframe')
  await map.locator('.trip-stop').first().waitFor()
  if ((await map.locator('.trip-stop').first().textContent()) !== '1') throw Error('First live stop must be numbered 1')
  await map.locator('.leaflet-control-zoom-in').click()
  await map.getByText('Toàn tuyến').click()
  await capture(page, 'map')
  await map.locator('.trip-stop').first().click()
  await capture(page, 'stop-info')
  await page.getByText('Đóng', { exact: true }).last().click()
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

export async function checkLargeText(page) {
  const original = page.viewportSize()
  const style = await page.addStyleTag({ content: '[dir="auto"] { font-size: 120% !important; line-height: 1.4 !important }' })
  try {
    for (const width of [320, 375, 412]) {
      await page.setViewportSize({ width, height: 812 })
      const button = page.getByRole('button', { name: 'Ghi chi phí', exact: true }).last()
      await button.scrollIntoViewIfNeeded()
      const box = await button.boundingBox()
      if (!box || box.x < 0 || box.x + box.width > width) throw Error('Expense action clipped at ' + width)
      await button.click({ trial: true })
    }
  } finally {
    await style.evaluate(node => node.remove())
    await page.setViewportSize(original)
  }
}
