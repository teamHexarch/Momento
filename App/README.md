# Momento for Android

The Android app, made with [Capacitor](https://capacitorjs.com). For now it opens the live website
(momento.hexarch.org) inside a native app, so:

- signing in works with the server exactly as it is today (the app is on the website's own address);
- every website update reaches the app straight away, without a new app release;
- native features (camera, push notifications, share sheet, join links that open the app) are added on top, one by one.

If the phone is offline when the app opens, it shows `www/offline.html` with a Try again button.

## What the app adds to the website

`www/app-bridge.js` runs inside the website, only in the app (`MainActivity` adds it to momento.hexarch.org pages
natively, so the website's security policy doesn't block it and the website itself is unchanged):

- **Back button:** closes the window on top (an album, a photo, a menu) the way Escape does on a computer, then goes
  back a page, then puts the app in the background
- **Status bar:** light or dark icons, following the site's theme
- **Share:** the site's Share buttons open Android's share sheet
- **Links:** other sites, and links that would open a new tab (the Terms, for example), open in a browser tab over
  the app, so an open album or upload window isn't lost
- **Downloads:** a photo or an album zip from the server goes through Android's download manager (signed in);
  photos downloaded from a selection are saved by `MomentoFilesPlugin`. Photos land in Pictures/Momento (so they
  show in the gallery), other files in Downloads/Momento
- **Permissions** for the camera (QR codes, taking photos), location (venue checks, events nearby) and the small
  vibrations the site gives; each is asked for only when the site needs it
- `<html class="is-app">` and `window.MomentoApp`, so the website can tell it's in the app

Not yet: push notifications, join links and QR codes that open the app, Google sign-in, and uploads that keep going
after you leave the app (they need server work or a release key: see the plan in the pull request).

## Settings

- App name **Momento**, app ID **org.hexarch.momento** (`capacitor.config.json`; the ID can't change once the app
  is on Google Play).
- Android 8 and newer (`android/variables.gradle`).

## Getting a test build (no Android Studio needed)

Every push that changes `App/` builds a test APK on GitHub: **Actions > Android app > the latest run > Artifacts >
momento-android-test**. Download it on an Android phone, open it, and allow "install unknown apps" when asked.
It's a debug build, for testing only; Play Store builds need the release signing key (later).

## Building on your own computer (optional)

Needs Node 24+ (Capacitor 9), JDK 21 and Android Studio (for the Android SDK).

```
cd App
npm ci
npx cap sync android
npx cap open android      # then Run in Android Studio, or:
cd android && ./gradlew assembleDebug
```

## The icon

The header's album glyph with its hourglass in the horizon colours (the pink and teal of the website's icon), on a
deep dusk background. `assets/source/make-icon.mjs` draws it (a light version too), `export-png.mjs` makes the PNGs
in `assets/`, and then, from `App/`:

```
npm run icons                           # splash screens (and icons, replaced by the next line)
node assets/source/android-icons.mjs    # the icon at every Android size, with themed-icon (monochrome) support
```

`assets/play-store-icon-512.png` is the Google Play listing icon.
