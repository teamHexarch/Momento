# Momento for Android (React Native)

The Momento app with its own screens, built with Expo and expo-router. It talks to the same server as the website,
`https://api.hexarch.org`, and it needs no server changes. It replaces the Capacitor app in `App/`, which only showed
the website inside a native shell. It keeps the same app ID, `org.hexarch.momento`.

## Get the test APK

1. Push to any branch that changes `Mobile/`, or run **Actions > Mobile app > Run workflow**.
2. When the run is green, open it and download **momento-rn-test** under Artifacts.
3. Unzip it, copy `app-release.apk` to the phone and open it. Allow "install unknown apps" when Android asks.

The APK is signed with React Native's public test key. Anyone can install it, but the Play Store won't take it
(see [Release key](#release-key-later)). If the old Capacitor test app is on the phone, uninstall it first: the two
use different keys, so Android won't install one over the other.

## Run it on your computer

```sh
cd Mobile
npm ci
npx expo run:android      # needs Android Studio's SDK and a phone or emulator
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests (join codes, upload batches) |
| `npm run i18n` | Rebuilds the translations in `src/i18n/generated/` and lists missing ones in `i18n-src/MISSING.md` |
| `npx expo export -p android` | Checks that the app's code bundles |

## What's in it

The layout follows the sketch: a header with **Θ MOMENTO** and a ☰ menu (Notifications, About us, Dark/Light,
Report an issue, Log out). The bottom bar has **Profile · Events · Scan and Join · Albums · Settings**, and the app
opens on Scan and Join.

| Area | Works |
| --- | --- |
| Scan and Join | QR scanner, 7-character code boxes, album preview, location check for events, requests that need host approval, `momento://join/CODE` links |
| Albums | List with invites, Hosting and Bookmarked filters; new album or event; host settings; share sheet with QR |
| Album | Live updates, sorting, upload queue (batches, retries, direct uploads), select to save, hide or delete with undo, download all, bin and hidden photos |
| Photo | Swipe through, reactions, comments, bookmark, save to gallery, report, delete |
| Events | Events near you (by distance), join requests, friend groups and invites |
| Games | Poll, quiz, photo battle, scavenger bingo, mystery crop, photo competition; hosts make and run them; leaderboards |
| Profile | Photo, name, email, password, signed-in devices, review Momento, log out |
| Settings | Email and phone alerts, permissions, theme, 12 languages (Arabic and Urdu right to left), less motion, cache, export data, delete account |
| Other | Log in with the device limit flow, forgot password, notifications inbox, Report an issue, About, Terms, Privacy |

### How the login works without server changes

The server keeps you logged in with the `momento_session` cookie. On Android, React Native's `fetch`, its images and
the sign-up WebView all share the system cookie store, so the login and its 12-hour renewal work by themselves.
Uploads and downloads that run natively don't use that store. The small local module `modules/momento-cookies`
gives them the cookie and saves any new cookie the server sends back.

## What needs a server change

The app works around these for now. Each one needs a server change to work properly:

| Feature | Now | What the server would need |
| --- | --- | --- |
| Google sign-in | Not in the app | Accept an Android Google ID token (a new Android OAuth client in Google Cloud). The client secret never goes in the app. |
| Push notifications | The app checks for new notifications every minute while it's open, and about every 15 minutes in the background | Firebase Cloud Messaging (a Firebase project, `google-services.json`, and the server sending to FCM) |
| Sign-up | Opens the website's sign-up form inside the app, because of reCAPTCHA | A captcha that works in apps, or reCAPTCHA keys for Android |
| Join links | `momento://` links and QR codes. `https://` links open the website | `/.well-known/assetlinks.json` with the release key's SHA-256, for Android App Links |
| Map | A list of events by distance, with OpenStreetMap place search (Photon) | A Google Maps Android API key, to show a map |

## Release key (later)

The Play Store needs the app signed with a key you keep forever. Make it on your own computer, not in CI or a chat:

```sh
keytool -genkeypair -v -storetype PKCS12 -keystore momento-release.p12 \
  -alias momento -keyalg RSA -keysize 4096 -validity 10000
```

- Keep the file and its password safe, with a backup. Losing it means you can't update the app.
- Add both to the repository's GitHub secrets, and the release workflow can sign with them.
- `*.p12`, `*.jks` and `*.key` are in `.gitignore`, so the key can't be committed by mistake.

## Layout

```
Mobile/
  app.json                Expo settings: app ID, permissions, plugins, fonts, splash
  modules/momento-cookies The cookie bridge for native uploads (Kotlin)
  scripts/build-i18n.mjs  Translations from Client/i18n-src and Mobile/i18n-src
  src/app/                Screens (expo-router: a file is a route)
  src/api/                The server's endpoints and types
  src/upload/             The upload queue
  src/poll/               Live album updates
  src/games/              Game views
  src/ui/, src/theme/     Components, the Shore and Moonlight themes
  tests/                  Unit tests
```
