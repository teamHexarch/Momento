# Momento

Share the photos from a party, wedding or trip in one album. A host creates an album or event, guests join with a code, link or QR code, and everyone adds their photos.

This repository holds the website (`Client/`, at <https://momento.hexarch.org>) and the server behind it (`Server/`, at `https://api.hexarch.org`). The Android app is in a separate repository.

## Run it on your computer

You need Node.js 22 or newer.

### The website, with sample data

No server or database needed: on your own computer the site fills itself with sample albums.

```bash
cd Client
npm ci
npm run dev        # http://localhost:3001
```

### The website and server together

You need a MongoDB database (a free MongoDB Atlas one works).

```bash
cd Client
npm ci
npm run build      # makes the website in Client/out

cd ../Server
npm ci
cp .env.example .env    # then set MONGODB_URI and JWT_SECRET, and add CLIENT_DIR=../Client/out
npm start               # http://localhost:4000
```

Photos are saved in `Server/uploads/` and emails are printed in the terminal until you add Amazon S3 and SES settings. Sign-up stays closed until the Google reCAPTCHA keys are set.

### Tests

| Command | Run it in | What it does |
|---|---|---|
| `npm run build` then `npm run test:e2e` | `Client/` | Opens the site in a desktop and a phone-sized browser and tests the main flows. First run `npm ci` in `Server/` and `npx playwright install chromium` in `Client/` |
| `bash scripts/run-tests.sh` | `Server/` | Server tests, on a temporary database |

## What's in it

| Area | Works |
|---|---|
| Home | Sign up and log in (email or Google), age check, join with a code |
| Albums | Create albums and events, join by code, link or QR, host approval and location check, cover pictures, bookmarks |
| Photos | Upload (including camera RAW files), reactions, comments, hide, report, download one or all, Recently deleted bin |
| Events | Public events near you on a 3D globe |
| Games | Scavenger bingo, mystery crop and photo competition |
| Groups | Share albums with the same people |
| Notifications | An inbox for reactions, new photos, joins and invites |
| Settings | Account details, signed-in devices, export your data, delete your account |
| Languages | 12, including Arabic and Urdu right to left |
| Safety | Automatic nudity check on uploads, reports and a review page for staff, location removed from photos |

## Built with

| Part | Uses |
|---|---|
| Website | Next.js (built as static files), React, TypeScript |
| Server | Node.js, Express, MongoDB (Mongoose) |
| Photos | Amazon S3, with Rekognition for the nudity check |
| Email | Amazon SES |
| Hosting | AWS Lightsail with Caddy, and CloudFront in front of the website |

## How logging in works

The server keeps you logged in with a cookie (`momento_session`) that page scripts cannot read. It is renewed as you use the site and expires after 7 days without use. Logging out or changing your password ends it on the server.

## How changes go live

`main` is protected, so every change goes through a pull request.

1. Push a branch and open a pull request. The server tests run, and so does the website test if `Client/` or `Server/` changed.
2. Merge it once the checks pass.
3. **Website changes** publish by themselves: GitHub builds and tests the site, and the server picks it up within a few minutes.
4. **Server changes** need one command on the server: `sudo momento-update`.

GitHub also checks every few minutes that the website and server are up.

## Switched off for now

The code is there, but these are off unless the server settings turn them on:

| Feature | Setting |
|---|---|
| Push notifications | `FEATURE_PUSH=on` |
| Weekly recap email | `FEATURE_RECAP=on` |
| Poll, quiz and photo battle games | `GAME_TYPES` |

## More detail

| File | About |
|---|---|
| [`Server/README.md`](Server/README.md) | Settings, AWS setup, security and privacy |
| [`Client/API_CONTRACT.md`](Client/API_CONTRACT.md) | What the website sends to the server and gets back |
| [`Server/GUEST-AND-NEARBY-API.md`](Server/GUEST-AND-NEARBY-API.md) | Joining as a guest and finding events nearby |

## Licence

Copyright (c) 2026 Studio Hexarch. All rights reserved: see [`LICENSE`](LICENSE). Parts made by others keep their own licences, listed on [the Licences page](https://momento.hexarch.org/licences) ([`Client/src/components/licences`](Client/src/components/licences)).
