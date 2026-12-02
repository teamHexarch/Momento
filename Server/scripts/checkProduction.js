// The launch checklist for the things only the live server knows (audit: security and backend items that code alone
// can't prove). Run it ON the server, where the real settings are:
//   cd /opt/momento && sudo docker compose exec api node scripts/checkProduction.js
// It prints PASS, FAIL or ASK for each item and exits 1 if anything fails. It changes nothing and prints no secret.
// ASK = something only you can check in the AWS / Atlas / GoDaddy consoles; the line says where.
import { config } from '../src/config/env.js';

const rows = [];
const add = (state, what, hint = '') => rows.push({ state, what, hint });
const check = (ok, what, hint) => add(ok ? 'PASS' : 'FAIL', what, ok ? '' : hint);
const e = process.env;

check(e.NODE_ENV === 'production', 'NODE_ENV is production', 'set NODE_ENV=production');
check(config.jwtSecret.length >= 48, 'JWT_SECRET is long (48+ characters)', 'openssl rand -base64 48, put it in server.env, then sudo momento-update (everyone is signed out)');
check(config.aws.hasKeys || e.AWS_ROLE_ARN, 'AWS keys (or a role) are set for photos and email', 'set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY for the momento-server user');
check(Boolean(config.aws.s3Bucket), 'Photos are in S3 (S3_BUCKET set)', 'set S3_BUCKET');
check(Boolean(config.aws.backupBucket) && config.aws.backupBucket !== config.aws.s3Bucket, 'Backups go to their own bucket (BACKUP_BUCKET differs from S3_BUCKET)', 'create a separate bucket (another AWS account is best), Versioning + Object Lock, and set BACKUP_BUCKET');
check(Boolean(config.aws.backupKeyId && config.aws.backupSecret), 'The backup bucket has its own write-only key (BACKUP_ACCESS_KEY_ID / BACKUP_SECRET_ACCESS_KEY)', 'make an IAM user that has only s3:PutObject on the backup bucket');
check(config.age.required, 'The 13+ age check is on (REQUIRE_AGE not off)', 'remove REQUIRE_AGE=off');
check(config.policies.uploadConsent, 'Upload agreement is required (UPLOAD_CONSENT=on)', 'set UPLOAD_CONSENT=on');
check(config.policies.enforce, 'Terms re-accept is enforced (REQUIRE_CONSENT=on)', 'set REQUIRE_CONSENT=on');
check(Boolean(config.security.alertEmail || config.security.alertWebhook), 'Security alerts go somewhere (SECURITY_ALERT_EMAIL or SECURITY_ALERT_WEBHOOK)', 'set SECURITY_ALERT_EMAIL to a mailbox someone reads');
check(Boolean(e.ADMIN_OWNER_EMAIL || e.ADMIN_STAFF_JSON), 'The staff owner is set up', 'set ADMIN_OWNER_EMAIL');
check(!config.features.push || Boolean(config.push.publicKey), 'Push is off, or has its keys', 'leave FEATURE_PUSH off, or set the VAPID keys');
check(!/^(change-me|test|secret)$/i.test(e.MONGODB_URI || ''), 'MONGODB_URI is set', 'set MONGODB_URI');
// The database is the name after the host in MONGODB_URI. Without it the server silently uses an empty database called
// "test" (this took the live API down on 3 Dec 2026 once the Atlas user was limited to the momento database).
const dbName = (() => { try { return new URL(config.mongoUri).pathname.replace(/^\//, ''); } catch { return ''; } })();
check(dbName === 'momento', 'MONGODB_URI names the database "momento" (not the empty default "test")', 'put /momento after the host: ...mongodb.net/momento?retryWrites=true&w=majority');

try {
  const res = await fetch(`${config.publicUrl || 'https://api.hexarch.org'}/api/health`, { signal: AbortSignal.timeout(8000) });
  check(res.ok, 'The public /api/health answers 200', 'the API is not reachable from outside: check Caddy and DNS');
} catch { add('ASK', 'The public /api/health answers 200', 'could not reach it from here; open https://api.hexarch.org/api/health yourself'); }

// What no program on the server can see. These are the points the code cannot earn.
add('ASK', 'Every leaked secret was rotated (JWT, AWS key, Atlas password, Google secret, VAPID) and the dates written down', 'AWS IAM, Atlas, Google Cloud consoles');
add('ASK', 'The old 1 GB Lightsail instance is deleted', 'Lightsail console');
add('ASK', 'SSH (port 22) is restricted to the browser SSH or your IP', 'Lightsail > Networking > IPv4 firewall');
add('ASK', 'The backup bucket has Versioning and Object Lock, and a restore was rehearsed (node scripts/restoreBackup.js --into <spare db>)', 'S3 console, then run the restore once');
add('ASK', 'An external uptime check watches /api/health, and a named person receives the alert', 'UptimeRobot or similar');
add('ASK', 'Lightsail CPU and status-check alarms, and an AWS billing alarm, exist (Lightsail has no memory alarm)', 'Lightsail > Metrics > Alarms; AWS Billing > Budgets');

const colour = { PASS: '\x1b[32m', FAIL: '\x1b[31m', ASK: '\x1b[33m' };
for (const r of rows) console.log(`${colour[r.state]}${r.state}\x1b[0m  ${r.what}${r.hint ? `\n      -> ${r.hint}` : ''}`);
const count = (s) => rows.filter((r) => r.state === s).length;
console.log(`\n${count('PASS')} pass, ${count('FAIL')} fail, ${count('ASK')} for you to confirm by hand.`);
process.exit(count('FAIL') ? 1 : 0);
