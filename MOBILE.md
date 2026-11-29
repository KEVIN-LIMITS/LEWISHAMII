# Tub Tussle — Android build

## Download & install

**[releases/TubTussle-1.1.0-debug.apk](releases/TubTussle-1.1.0-debug.apk)** (4.8 MB, Android 5.1+)

Direct link:
`https://github.com/KEVIN-LIMITS/LEWISHAMII/raw/main/releases/TubTussle-1.1.0-debug.apk`

1. Open the link on your phone and tap **Download** (on GitHub use the download / raw button).
2. Tap the file when it finishes. Android will ask to allow installs from this app — allow it.
3. Open **Tub Tussle** from your app drawer.

The APK is signed with the standard Android debug key, so it installs on any phone but it is
not a Play Store upload. Uninstall the old one before installing a newer build.

## What works in this build (1.1.0)

- **Fart-only movement.** The joystick walks your bather around the rim of the tub to aim the
  nozzle; the hull no longer turns with the stick. Firing a fart is the only thing that moves
  the tub — a kick plus a short gas burn, then water drag and momentum.
- **Slide Crew** — a new co-op mode for 1–4 bathers sharing **one** tub down a water slide.
  Each rider aims their own nozzle; two or more blasts within half a second give a crew boost.
  Spikes, spike walls and rolling logs shove the tub and scrub speed.
- **Play → Solo (Play vs Bots)** — a full match against bots, completely offline. All five
  modes (Slide Race, Tub Football, Sumo Splash, Sinking Spa, Slide Crew) run on the same
  physics, AI and rules as the multiplayer server (Slide Crew fills with three bots).
- Cosmetics, levels, coins, achievements and daily challenges save on the device.
- Settings for graphics quality, audio, HUD button positions and control sizes.
- Rendering scales resolution at runtime and drops sun shadows on slow devices to hold frame rate.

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
(`.github/workflows/android-apk.yml`) in the Actions tab. Pushing a tag like `v1.1.0`
also builds the APK and attaches it to a GitHub Release automatically.

### Changing app identity / signing

- App id, name and splash art: `capacitor.config.ts` and `android/app/src/main/res/`.
- Version: `versionName` / `versionCode` in `android/app/build.gradle` (also bump
  `package.json` — the CI workflow names the artifact from it).
- For a store / shareable release build, generate a keystore and add a `signingConfig`
  to `android/app/build.gradle`; debug builds are signed with the per-machine debug key.
