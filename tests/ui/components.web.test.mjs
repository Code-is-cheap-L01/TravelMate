import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { chromium } from 'playwright-core'

// Bundle the fixture in memory using the compiler already installed with tsx.
const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('tsx'))('esbuild')

test('pilot controls on React Native Web', async t => {
  const { outputFiles } = await build({
    entryPoints: ['tests/ui/components.web.tsx'], write: false, bundle: true,
    alias: { 'react-native': 'react-native-web' },
    define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
    loader: { '.ttf': 'dataurl', '.js': 'jsx' }, jsx: 'automatic',
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.json'],
    plugins: [{
      name: 'browser-fonts',
      setup(builder) {
        // Outside Expo, load the installed Ionicons TTF directly using the browser API.
        builder.onResolve({ filter: /^expo-font$/ }, () => ({ path: 'expo-font', namespace: 'fixture' }))
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `
            const loaded = new Set()
            export const isLoaded = name => loaded.has(name)
            export async function loadAsync(fonts) {
              for (const [name, url] of Object.entries(fonts)) {
                document.fonts.add(await new FontFace(name, 'url(' + url + ')').load())
                loaded.add(name)
              }
            }
          `,
        }))
      },
    }],
  })
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  await page.setContent('<style>body{margin:0}#root{height:100vh;display:flex}</style><div id="root"></div>')
  await page.addScriptTag({ content: outputFiles[0].text })
  const button = name => page.getByRole('button', { name, exact: true })
  await button('Lưu').waitFor()
  for (const width of [320, 375, 430]) {
    await page.setViewportSize({ width, height: 812 })
    await page.evaluate(() => document.fonts.ready)
    // Wait for useWindowDimensions to apply the compact page margin after resize.
    await page.waitForFunction(margin =>
      document.querySelector('[role="tablist"]').getBoundingClientRect().left === margin + 16,
    width < 360 ? 12 : 16)
    const positions = () => page.getByRole('tab').evaluateAll(nodes =>
      nodes.map(node => [node.offsetLeft, node.offsetTop, node.offsetWidth]))
    const before = await positions()
    assert.equal(new Set(before.map(([, top]) => top)).size, 1)
    await page.getByRole('tab', { name: 'Sắp xếp' }).click()
    assert.deepEqual(await positions(), before)
    await page.getByRole('tab', { name: 'Theo chặng' }).click()
    const sizes = await page.locator('[role=button],[role=tab]').evaluateAll(nodes =>
      nodes.map(node => [node.ariaLabel, node.offsetWidth, node.offsetHeight, node.scrollWidth]))
    assert.ok(sizes.length >= 10)
    for (const [label, w, h, content] of sizes) {
      assert.ok(w >= 44 && h >= 44 && content <= w && w <= width, JSON.stringify({ label, width, w, h, content }))
    }
  }
  await page.setViewportSize({ width: 320, height: 812 })
  const save = button('Lưu')
  await save.hover()
  const background = () => save.evaluate(node => getComputedStyle(node).backgroundColor)
  const resting = await background()
  await page.mouse.down()
  await page.waitForFunction(color =>
    getComputedStyle(document.querySelector('[aria-label="Lưu"]')).backgroundColor !== color, resting)
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await button('Hủy').waitFor({ state: 'hidden' })
  for (const name of ['Xóa', 'Đang lưu']) {
    assert.ok(await button(name).isDisabled())
    await button(name).click({ force: true })
  }
  assert.equal(await button('Đang lưu').getAttribute('aria-busy'), 'true')
  await page.getByRole('tab', { name: 'Theo giờ' }).click()
  assert.equal(await page.getByRole('tab', { selected: true }).getAttribute('aria-label'), 'Theo giờ')
  await button('Trở lại').click()
  assert.equal(await page.getByRole('tab', { selected: true }).getAttribute('aria-label'), 'Theo chặng')
  await button('Ngày đầu tiên').click()
  assert.equal(await button('Ngày đầu tiên').getAttribute('aria-pressed'), 'true')
  const field = page.getByRole('textbox', { name: 'Tên' })
  await page.getByRole('alert').waitFor()
  assert.equal(await field.getAttribute('aria-invalid'), 'true')
  assert.equal(await field.getAttribute('aria-describedby'), await page.getByRole('alert').getAttribute('id'))
  await field.fill('Đà Nẵng')
  assert.equal(await field.getAttribute('aria-invalid'), null)
  assert.equal(await field.getAttribute('aria-describedby'), null)
  await page.getByRole('alert').waitFor({ state: 'hidden' })
  assert.equal(await field.inputValue(), 'Đà Nẵng')
  assert.equal(await field.evaluate(node => getComputedStyle(node).outlineWidth), '2px')
  assert.equal(await page.getByRole('progressbar', { name: 'Tiến độ' }).getAttribute('aria-valuenow'), '2')
  assert.equal(await page.getByRole('progressbar', { name: 'Trống' }).count(), 0)
  // A preference change must apply to both types of overlay without reloading.
  for (const reducedMotion of ['no-preference', 'reduce', 'no-preference']) {
    await page.emulateMedia({ reducedMotion })
    for (const name of ['Lưu', 'Mở hồ sơ']) {
      await button(name).click()
      // RN Web fixes the inner dialog before its outer animation wrapper is visible.
      // Inspect the whole chain so a hidden parent cannot satisfy this wait.
      await page.waitForFunction(() => {
        const cancel = document.querySelector('[aria-label="Hủy"]')
        let fixed = false
        for (let el = cancel; el; el = el.parentElement) {
          const style = getComputedStyle(el)
          if (Number(style.opacity) === 0) return false
          if (style.position === 'fixed') {
            if (style.pointerEvents === 'none') return false
            fixed = true
          }
        }
        return fixed
      })
      const animated = await button('Hủy').evaluate(node => {
        for (let el = node; el; el = el.parentElement) {
          if (getComputedStyle(el).animationName !== 'none') return true
        }
        return false
      })
      assert.equal(animated, reducedMotion === 'no-preference', name + ' / ' + reducedMotion)
      await button('Hủy').click()
      await button('Hủy').waitFor({ state: 'hidden' })
    }
  }
  // Stress wrapping at 320px. This is a browser approximation of enlarged text.
  await page.addStyleTag({ content: '[dir="auto"], input {font-size: 28px !important; line-height: 38px !important}' })
  assert.equal(await page.getByText('Theo chặng', { exact: true }).evaluate(n => getComputedStyle(n).fontSize), '28px')
  const clipped = await page.locator('[role=button],[role=tab],[role=tablist]').evaluateAll(nodes =>
    nodes.filter(n => n.scrollWidth > n.offsetWidth || n.scrollHeight > n.offsetHeight ||
      n.getBoundingClientRect().right > innerWidth).map(n => n.ariaLabel ?? n.role))
  assert.deepEqual(clipped, [])
  assert.deepEqual(errors, [])
})
