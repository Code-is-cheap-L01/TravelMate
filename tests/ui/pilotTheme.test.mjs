import assert from 'node:assert/strict'
import test from 'node:test'
import { pilotTheme as theme } from '../../src/shared/pilotTheme.ts'

function luminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i)
  const [r, g, b] = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b, minimum) {
  const x = luminance(a)
  const y = luminance(b)
  const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  assert.ok(ratio >= minimum, `${a} and ${b}: ${ratio.toFixed(2)} < ${minimum}`)
}

test('readable labels including pressed and disabled controls', () => {
  for (const variants of [theme.button, theme.feedback, theme.choice, theme.card, [theme.disabled, theme.field]]) {
    for (const { foreground, background, pressedBackground } of Object.values(variants)) {
      contrast(foreground, background, 4.5)
      if (pressedBackground) contrast(foreground, pressedBackground, 4.5)
    }
  }
  const { color, field } = theme
  contrast(field.placeholder, field.background, 4.5)
  for (const surface of [color.canvas, color.surface]) {
    for (const ink of [color.text, color.supporting, color.navigation, color.action]) {
      contrast(ink, surface, 4.5)
    }
  }
})

test('control borders and focus ring remain distinguishable', () => {
  const { color, field, choice } = theme
  for (const surface of [color.canvas, color.surface]) {
    for (const edge of [theme.focus.color, field.border, field.focusedBorder, field.invalidBorder,
      theme.button.outline.border, choice.default.border, choice.selected.border]) {
      contrast(edge, surface, 3)
    }
  }
  contrast(choice.selected.border, choice.selected.background, 3)
})

test('Figma brand, accessible primary action and teal progress stay distinct', () => {
  assert.equal(theme.color.brand, '#006FFD')
  assert.equal(theme.button.primary.background, '#0063DF')
  assert.equal(theme.choice.selected.border, theme.color.action)
  assert.equal(theme.progress.fill, '#0D9488')
  contrast(theme.progress.fill, theme.progress.track, 3)
  for (const state of ['success', 'warning', 'error']) {
    assert.equal(theme.feedback[state].accent, theme.palette[state][0])
    assert.equal(theme.feedback[state].background, theme.palette[state][2])
  }
})

test('minimum target sizes and text line heights', () => {
  assert.ok(theme.layout.minTouchSize >= 44)
  assert.ok(theme.layout.minControlHeight >= 48)
  for (const style of Object.values(theme.text)) assert.ok(style.lineHeight > style.fontSize)
})
