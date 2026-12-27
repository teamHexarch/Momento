import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = process.env;

function required(name) {
  const v = env[name];
  if (!v) throw new Error(`${name} is not set. Add it to Server/.env (see Settings in README.md).`);
  return v;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret === 'change-me' && env.NODE_ENV === 'production') throw new Error('Set a real JWT_SECRET before running in production.');
// A short secret could be guessed, and with it anyone could forge a login: production refuses to start
if (jwtSecret.length < 32 && env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET is shorter than 32 characters. Make a long random one (openssl rand -base64 48) and set it in the settings; everyone will need to log in again.');
}

const trimSlash = (u) => u.replace(/\/+$/, '');
// Where this API is reached (e.g. https://api.hexarch.org)
const publicUrl = trimSlash(env.PUBLIC_URL || `http://localhost:${env.PORT || 4000}`);
// Where people open the site (e.g. https://hexarch.org). Locally the API serves the pages itself.
const frontendUrl = trimSlash(env.FRONTEND_URL || publicUrl);
// Sites allowed to call the API from the browser with the login cookie: the site itself, plus the
// local preview (localhost:3000) only when not in production. CORS_ORIGINS replaces the list.
const isProduction = env.NODE_ENV === 'production';
const corsOrigins = (env.CORS_ORIGINS || [frontendUrl, ...(isProduction ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000'])].join(','))
  .split(',').map((o) => trimSlash(o.trim())).filter(Boolean);

const topics = (env.SES_SNS_TOPIC_ARNS || '').split(',').map((s) => s.trim()).filter(Boolean);
const isTopic = (s) => /^arn:aws:sns:[a-z]{2}(-[a-z]+)+-\d:\d{12}:[\w-]{1,256}$/.test(s);

export const config = {
  // The sign-up "are you human?" check (Google reCAPTCHA). Sign-up is closed until both keys are set.
  // Only tokens solved on CAPTCHA_HOSTNAMES (default: FRONTEND_URL's) count.
  captcha: {
    siteKey: env.RECAPTCHA_SITE_KEY || '',
    secretKey: env.RECAPTCHA_SECRET_KEY || '',
    hostnames: (env.CAPTCHA_HOSTNAMES || new URL(frontendUrl).hostname).split(',').map((s) => s.trim()).filter(Boolean),
  },
  port: Number(env.PORT) || 4000,
  // Proxies in front of the server (see app.js)
  trustProxy: Number.isInteger(Number(env.TRUST_PROXY)) && env.TRUST_PROXY !== '' && env.TRUST_PROXY != null ? Number(env.TRUST_PROXY) : 1,
  mongoUri: required('MONGODB_URI'),
  jwtSecret,
  // How long a login lasts without being used (its token is renewed every 12 hours of use)
  tokenDays: Number(env.TOKEN_DAYS) || 7,
  publicUrl,
  verificationBaseUrl: trimSlash(env.EMAIL_VERIFICATION_BASE_URL || publicUrl),
  frontendUrl,
  corsOrigins,
  // The API serves the Client pages only when the site and API share an address (local development)
  serveClient: frontendUrl === publicUrl,
  secureCookies: publicUrl.startsWith('https://'),
  clientDir: path.resolve(serverRoot, env.CLIENT_DIR || '../Client'),
  uploadDir: path.resolve(serverRoot, env.UPLOAD_DIR || 'uploads'),
  // Each photo may be up to MAX_UPLOAD_MB (50). Camera RAW files (CR2, CR3, NEF, ARW, RAF, DNG...) are
  // much bigger by nature, so they skip that limit; MAX_RAW_UPLOAD_MB (300) is only a safety ceiling
  maxUploadBytes: (Number(env.MAX_UPLOAD_MB) || 50) * 1024 * 1024,
  maxRawUploadBytes: (Number(env.MAX_RAW_UPLOAD_MB) || 300) * 1024 * 1024,
  // Amazon Web Services: photos in the S3 bucket S3_BUCKET (otherwise UPLOAD_DIR on this machine) and
  // email through Amazon SES. Access comes from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (an IAM user
  // that may only use the photo bucket and send email), which the AWS SDK reads by itself.
  aws: {
    region: env.AWS_REGION || 'ap-southeast-2',
    s3Bucket: env.S3_BUCKET || '',
    // Optional, recommended (audit C2): the daily database backup goes to its own bucket (BACKUP_BUCKET, with
    // Versioning and Object Lock on) using its own key that may only add files (BACKUP_ACCESS_KEY_ID /
    // BACKUP_SECRET_ACCESS_KEY, s3:PutObject on that bucket only). Then a leaked server key can't delete the backups.
    // Old backups are removed by the bucket's lifecycle rule, not by the server. Unset: backups stay in S3_BUCKET.
    backupBucket: env.BACKUP_BUCKET || '',
    backupKeyId: env.BACKUP_ACCESS_KEY_ID || '',
    backupSecret: env.BACKUP_SECRET_ACCESS_KEY || '',
    hasKeys: Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY),
    // Optional: photos served through Amazon CloudFront (faster, cheaper) instead of straight from the
    // bucket. All three are needed; see "Faster photos with CloudFront" in README.md.
    cloudfront: {
      domain: (env.CLOUDFRONT_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''),
      keyPairId: env.CLOUDFRONT_KEY_PAIR_ID || '',
      privateKey: (env.CLOUDFRONT_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    },
  },
  google: { clientId: env.GOOGLE_CLIENT_ID || '', clientSecret: env.GOOGLE_CLIENT_SECRET || '' },
  // Google Maps JavaScript API key for picking the venue (a browser key: restrict it to your site's
  // address in Google Cloud). Without it, hosts set the venue from their current location instead.
  mapsApiKey: env.GOOGLE_MAPS_API_KEY || '',
  email: {
    // The sender people see, e.g. "Momento <team@hexarch.org>" (its domain verified in Amazon SES)
    from: env.EMAIL_FROM || '',
    // Where replies go, so "reply to this email" reaches a person
    replyTo: env.EMAIL_REPLY_TO || '',
    // The Amazon SNS topics that tell this server about bounces and spam complaints (routes/emailEventRoutes.js), by their
    // full names, comma-separated: arn:aws:sns:ap-southeast-2:<account number>:<name>. Unset: that address is off
    // (snsWrong: how many entries aren't one; they are left out, and server.js says so when it starts)
    snsTopics: topics.filter(isTopic),
    snsWrong: topics.filter((s) => !isTopic(s)).length,
  },
  // The team inbox for everything people send us (reviews, support messages, photo reports): TEAM_EMAIL, e.g. the
  // team's Gmail (the older SUPPORT_EMAIL works too). services/teamMail.js tags each one so a filter can label it.
  support: { inbox: env.TEAM_EMAIL || env.SUPPORT_EMAIL || 'team@hexarch.org' },
  // Who is emailed when someone asks for a declined picture to be reviewed (the review page is review.html)
  staffReview: { inbox: env.STAFF_REVIEW_EMAIL || 'team@hexarch.org' },
  // Push notifications to phones and computers (Web Push). Make the pair once with
  // "npx web-push generate-vapid-keys"; without them, notifications only show in the inbox.
  push: {
    publicKey: env.VAPID_PUBLIC_KEY || '',
    privateKey: env.VAPID_PRIVATE_KEY || '',
    subject: env.VAPID_SUBJECT || 'mailto:team@hexarch.org',
  },
  isProduction,
  // The Terms and Privacy Policy versions people must have accepted. REQUIRE_CONSENT=on makes accepting
  // the current versions a condition for using the site (off until the site asks for it).
  policies: {
    tos: env.TOS_VERSION || '2026-11-20',
    privacy: env.PRIVACY_VERSION || '2026-11-19',
    enforce: env.REQUIRE_CONSENT === 'on',
    // UPLOAD_CONSENT=on: uploading to an album needs the upload agreement for the current Terms version
    // (POST /api/albums/:id/consent). Off until the website sends it; the agreement is recorded either way.
    uploadConsent: env.UPLOAD_CONSENT === 'on',
  },
  // Parked features (audit, anti-bloat): off until usage data says they earn their upkeep. Each is switched on with
  // an environment variable (FEATURE_GROUPS=on, FEATURE_PUSH=on, FEATURE_RECAP=on, GAME_TYPES=poll,trivia,...).
  // The test scripts (NODE_ENV=test) run with everything on, so the parked code stays tested.
  features: {
    groups: env.FEATURE_GROUPS !== 'off',   // on (asked for back on 3 Dec 2026); FEATURE_GROUPS=off parks them
    push: env.FEATURE_PUSH ? env.FEATURE_PUSH === 'on' : env.NODE_ENV === 'test',
    recap: env.FEATURE_RECAP ? env.FEATURE_RECAP === 'on' : env.NODE_ENV === 'test',
    // The game types hosts can start. On: scavenger bingo, mystery crop and the photo competition. Parked: poll, quiz and photo battle
    gameTypes: (env.GAME_TYPES || (env.NODE_ENV === 'test' ? 'poll,trivia,battle,bingo,crop,contest' : 'bingo,crop,contest')).split(',').map((t) => t.trim()).filter(Boolean),
  },
  // Unused albums (24 months) and accounts (36 months) are deleted after two warning emails (services/retention.js)
  retention: env.RETENTION !== 'off',
  // The age check at sign-up (email and Google): under 16s are refused, 16 and 17 need a parent or guardian's OK.
  // The birth date is required for every new account since 28 Nov 2026 (REQUIRE_AGE=off turns that off; the test
  // scripts run with NODE_ENV=test, where it's off unless REQUIRE_AGE=on)
  age: { required: env.REQUIRE_AGE ? env.REQUIRE_AGE === 'on' : env.NODE_ENV !== 'test', minimum: 16, adult: 18 },
  // Where security alerts go (both optional; they're always in the server log too)
  security: { alertEmail: env.SECURITY_ALERT_EMAIL || '', alertWebhook: env.SECURITY_ALERT_WEBHOOK || '' },
  // The admin team (photo moderation, reports, thresholds): at most 6 people, each signing in to their own account and
  // entering their own 6-character code (services/adminStaffService.js). Seeded at start-up from ADMIN_STAFF_JSON, or
  // ADMIN_OWNER_EMAIL + ADMIN_OWNER_CODE (+ ADMIN_OWNER_NAME); only empty slots are filled.
};
