// Runs after `npx cap add android`: drops in the native share-in plugin, declares what the app
// opens and needs, replaces the template icon and splash with Shredline's, and wires release
// signing and the version from environment variables (the CI secrets).
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = 'android/app'
const main = join(root, 'src/main')
const pkgDir = join(main, 'java/app/shredline/guitar')
if (!existsSync(root)) throw new Error('android/ is missing: run `npx cap add android` first')

// 1. Native sources (replaces the generated MainActivity).
mkdirSync(pkgDir, { recursive: true })
for (const f of readdirSync('native')) if (f.endsWith('.java')) cpSync(join('native', f), join(pkgDir, f))

// 2. Manifest: share targets, file associations, permissions, both orientations.
const manifestPath = join(main, 'AndroidManifest.xml')
let manifest = readFileSync(manifestPath, 'utf8')
const types = [
  'application/octet-stream', 'application/x-guitar-pro', 'application/gpx+xml', 'application/zip',
  'audio/midi', 'audio/x-midi', 'audio/mid', 'application/x-midi',
  'application/vnd.recordare.musicxml+xml', 'application/vnd.recordare.musicxml', 'application/xml', 'text/xml',
]
const mimeLines = (list) => list.map((t) => `                <data android:mimeType="${t}" />`).join('\n')
const filters = `
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
${mimeLines(types)}
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
${mimeLines(types)}
            </intent-filter>
`
if (!manifest.includes('android.intent.action.SEND')) {
  manifest = manifest.replace(/(<category android:name="android.intent.category.LAUNCHER" \/>\s*<\/intent-filter>)/, `$1\n${filters}`)
}
const perms = `
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
`
if (!manifest.includes('RECORD_AUDIO')) manifest = manifest.replace('</manifest>', perms + '</manifest>')
manifest = manifest.replace('android:allowBackup="true"', 'android:allowBackup="true"\n        android:hardwareAccelerated="true"')
writeFileSync(manifestPath, manifest)
if (!manifest.includes('android.intent.action.SEND') || !manifest.includes('RECORD_AUDIO')) throw new Error('manifest patch failed')

// 3. Release signing and version from env.
const gradlePath = join(root, 'build.gradle')
let gradle = readFileSync(gradlePath, 'utf8')
if (!gradle.includes('KEYSTORE_PATH')) {
  gradle = gradle
    .replace(/versionCode\s+\d+/, 'versionCode((System.getenv("VERSION_CODE") ?: "1") as Integer)')
    .replace(/versionName\s+"[^"]*"/, 'versionName System.getenv("VERSION_NAME") ?: "1.0.0"')
    .replace(
      /buildTypes\s*\{/,
      `signingConfigs {
        release {
            def ks = System.getenv("KEYSTORE_PATH")
            if (ks) {
                storeFile file(ks)
                storeType "pkcs12"
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {`,
    )
    .replace(/release\s*\{\s*minifyEnabled/, 'release {\n            if (System.getenv("KEYSTORE_PATH")) signingConfig signingConfigs.release\n            minifyEnabled')
  writeFileSync(gradlePath, gradle)
}
if (!gradle.includes('signingConfig signingConfigs.release')) throw new Error('could not wire release signing into build.gradle')

// 4. Icon: the pick on near-black, as an adaptive icon with a themed (monochrome) layer.
const res = join(main, 'res')
const pickGroup = (fill, stroke) => `  <group android:translateX="18.8" android:translateY="18.5" android:scaleX="2.2" android:scaleY="2.2">
    <path android:fillColor="${fill}" android:pathData="M16,28c-4.2,-4.4 -9.5,-11.8 -9.5,-16.7C6.5,7 10.8,4.3 16,4.3s9.5,2.7 9.5,7C25.5,16.2 20.2,23.6 16,28z"/>
    <path android:strokeColor="${stroke}" android:strokeWidth="2.1" android:strokeLineCap="round" android:pathData="M9.2,12.4h13.6M12.2,17.2h7.6"/>
  </group>`
const vec = (body) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n${body}\n</vector>\n`
for (const d of ['drawable', 'drawable-v24']) mkdirSync(join(res, d), { recursive: true })
writeFileSync(join(res, 'drawable-v24/ic_launcher_foreground.xml'), vec(pickGroup('#FF4D1F', '#140703')))
writeFileSync(join(res, 'drawable/ic_launcher_foreground.xml'), vec(pickGroup('#FF4D1F', '#140703')))
writeFileSync(join(res, 'drawable/ic_launcher_monochrome.xml'), vec(pickGroup('#FFFFFFFF', '#00000000')))
writeFileSync(join(res, 'drawable/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#0B0B0C"/></shape>\n')
writeFileSync(join(res, 'values/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0B0C</color>\n</resources>\n')
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>\n</adaptive-icon>\n'
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptive)
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive)
// Legacy PNG icons (Android 7) and removal of the template's foreground PNGs.
cpSync('native/res', res, { recursive: true })
for (const d of readdirSync(res)) {
  if (!d.startsWith('mipmap-') || d.includes('anydpi')) continue
  const p = join(res, d, 'ic_launcher_foreground.png')
  if (existsSync(p)) rmSync(p)
}

// 5. Splash: near-black with the pick, no template artwork.
for (const d of readdirSync(res)) {
  const p = join(res, d, 'splash.png')
  if (existsSync(p)) rmSync(p)
}
writeFileSync(
  join(res, 'drawable/splash.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n    <item android:drawable="@color/ic_launcher_background"/>\n    <item android:drawable="@drawable/ic_launcher_foreground" android:gravity="center" android:width="160dp" android:height="160dp"/>\n</layer-list>\n',
)
writeFileSync(
  join(res, 'values/styles.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.DarkActionBar">
        <item name="colorPrimary">#0B0B0C</item>
        <item name="colorPrimaryDark">#0B0B0C</item>
        <item name="colorAccent">#FF4D1F</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:windowBackground">@color/ic_launcher_background</item>
        <item name="android:statusBarColor">#0B0B0C</item>
        <item name="android:navigationBarColor">#0B0B0C</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/ic_launcher_background</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/ic_launcher_foreground</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
        <item name="android:background">@drawable/splash</item>
    </style>
</resources>
`,
)

console.log('android setup: share-in plugin, intents, permissions, signing, icon, splash')
