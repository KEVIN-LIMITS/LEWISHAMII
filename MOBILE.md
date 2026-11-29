# Tub Tussle — Android build

## Download & install

**[releases/TubTussle-1.0.0-debug.apk](releases/TubTussle-1.0.0-debug.apk)** (4.8 MB, Android 5.1+)

1. Open the link on your phone and tap **Download** (on GitHub use the download / raw button).
2. Tap the file when it finishes. Android will ask to allow installs from this app — allow it.
3. Open **Tub Tussle** from your app drawer.

The APK is signed with the standard Android debug key, so it installs on any phone but it is
not a Play Store upload. Uninstall the old one before installing a newer build.

## What works in this build

- **Play → Solo (Play vs Bots)** — a full match against five bots, completely offline.
  All four modes (Slide Race, Tub Football, Sumo Splash, Sinking Spa), the same physics,
  AI and rules the multiplayer server uses.
- Cosmetics, levels, coins, achievements and daily challenges save on the device.
- Settings for graphics quality, audio, HUD button positions and control sizes.

Online rooms need the Node game server (`npm start`), which is not bundled inside the app,
so Quick Match is disabled in the packaged build. Solo is the way to test gameplay.

## Rebuilding the APK

Requirements: Node 20+, JDK 17, Android SDK platform 34 + build-tools 34.0.0.

```bash
npm ci
npm run build          # web client into dist/
npx cap copy android   # copy dist/ into the native project
cd android && ./gradlew assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`.

To rebuild and publish from GitHub, run the **Android APK** workflow
(`.github/workflows/android-apk.yml`) in the Actions tab. Pushing a tag like `v1.0.1`
also builds the APK and attaches it to a GitHub Release automatically.

### Changing app identity / signing

- App id, name and splash art: `capacitor.config.ts` and `android/app/src/main/res/`.
- Version: `versionName` / `versionCode` in `android/app/build.gradle`.
- For a store / shareable release build, generate a keystore and add a `signingConfig`
  to `android/app/build.gradle`; debug builds are signed with the per-machine debug key.
