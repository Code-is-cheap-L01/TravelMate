const { withFinalizedMod } = require('expo/config-plugins')
const { readFile, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

// icon.png fills its canvas. Keep the mark inside Android's 66/108 adaptive
// icon safe zone, without adding margins to the same image in TravelBanner.
module.exports = config => withFinalizedMod(config, ['android', async mod => {
  const res = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/mipmap-anydpi-v26')
  for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const file = join(res, name)
    const xml = await readFile(file, 'utf8')
    const foreground = '<foreground android:drawable="@mipmap/ic_launcher_foreground"/>'
    const inset = `<foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="20%" />
    </foreground>`
    if (xml.includes(foreground)) await writeFile(file, xml.replace(foreground, inset))
  }
  return mod
}])
