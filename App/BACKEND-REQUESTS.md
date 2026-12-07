# Server changes the Android app needs

The app (App/) opens the live website inside a native shell, so it already works with the server as it is today:
email sign-in, albums, uploads, games. Each item below unlocks the next part of the app. Most urgent first.

## 1. Google sign-in from the app

**Why:** Google blocks its sign-in inside apps that show a website, so "Continue with Google" won't work in the
app. The app will use Android's own Google sign-in instead (Credential Manager), which hands the app a Google
**ID token** directly, not the one-time code the website's popup gets.

**Server:** `POST /api/auth/google` also accepts `{ idToken }`. Check it with
`googleClient.verifyIdToken({ idToken, audience: config.google.clientId })` (the app asks Google for a token for the
website's own client ID, so the audience is the same), then carry on exactly as today after the code exchange: same
user lookup, consent record and session. The `{ code }` path stays as it is for the website.

**Google Cloud console** (whoever owns the Google project): add an **Android** OAuth client for package
`org.hexarch.momento` with the app's signing certificate's SHA-1 (the app team will send it once the release key
exists). No secret is involved.

## 2. Push notifications to the app

**Why:** the website's browser push (web-push, VAPID) doesn't work inside an app. Android apps get pushes through
Firebase Cloud Messaging (FCM).

**Server:**
- `POST /api/notifications/push/device` `{ token, platform: 'android' }` (signed in) stores the FCM token for the
  account, and `DELETE` with the same body removes it (on sign-out). Several devices per account; drop a token when
  FCM reports it's no longer valid.
- Wherever a web push is sent today (new photos, game winners, invites, reminders), also send it through the
  Firebase Admin SDK to the account's FCM tokens, with the same title, text and link (`data.url`, the page to open).
- A Firebase service account key as a server secret (the app team creates the Firebase project and shares access).

## 3. The login device limit

**Why:** the app counts as a device. A guest with the website on their phone's browser and the app soon reaches the
limit of 3 (this was already item 2 in Client/BACKEND-REQUESTS.md).

**Server:** raise the limit to 10 (`services/deviceLogin.js`), and for guests (accounts that only join albums) sign
the oldest device out instead of sending the takeover email.

## 4. Later: the app with its own screens (stage 2)

**Why:** for the app to open instantly and show albums offline, it will carry its own copy of the interface instead
of loading the website. It then runs at `https://localhost` inside the app, which is another site as far as cookies
are concerned, so today's sign-in cookie (`SameSite=Lax`) wouldn't be sent.

**Server (when we get there; not needed yet):**
- Allow the app's origin `https://localhost` in CORS, with credentials.
- Sign-in for the app with a token instead of the cookie: the login endpoints return a token when the app asks
  (for example `client: 'android'`), and the API accepts `Authorization: Bearer <token>`, with the same expiry and
  device-limit rules as the cookie session, and sign-out revoking it.
