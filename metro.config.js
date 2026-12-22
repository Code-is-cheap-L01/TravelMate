const { getDefaultConfig } = require('expo/metro-config')
const fs = require('node:fs')
const path = require('node:path')

// Package the same self-contained page for Android WebView and the web preview.
// Leaflet's optional default marker and layer picker aren't used by this map.
const read = (file) => fs.readFileSync(file, 'utf8')
const css = read(require.resolve('leaflet/dist/leaflet.css')).replace(
  /background-image:\s*url\(images\/[^)]+\);/g,
  '',
)
const js = read(require.resolve('leaflet/dist/leaflet.js')).replace(
  /\/\/# sourceMappingURL=.*$/m,
  '',
)
const html = read(path.join(__dirname, 'src/features/live-trip/map/map.html'))
  .replace('/* LEAFLET_CSS */', () => css)
  .replace('/* LEAFLET_JS */', () => js)
const output = path.join(__dirname, 'src/features/live-trip/map/map.generated.json')
const content = JSON.stringify({ html })
if (!fs.existsSync(output) || read(output) !== content) fs.writeFileSync(output, content)
const config = getDefaultConfig(__dirname)
config.resolver.assetExts.push('wasm')
module.exports = config
