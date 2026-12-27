// Restores the database from one of the server's own backups (see src/services/jobs.js):
// backups/day-<YYYY-MM-DD>/ (the last 14 days; older backups may be day-Mon … day-Sun) or backups/month-<YYYY-MM>/.
//
// Where it reads from: the backup bucket (BACKUP_BUCKET) with its own READ-ONLY key (BACKUP_READ_ACCESS_KEY_ID /
// BACKUP_READ_SECRET_ACCESS_KEY: s3:GetObject and s3:ListBucket on that bucket, nothing else; the server's own backup
// key can only add files). Without BACKUP_BUCKET, the older backups in the photo storage.
//
//   node scripts/restoreBackup.js day-2026-11-28                                   (shows what's in it)
//   node scripts/restoreBackup.js day-2026-11-28 --apply --into momento-restore-test --check --drop
//       restores into a spare database on the same cluster, checks every collection's count against the backup,
//       then deletes the spare database (the restore test, audit: "restore into a spare Atlas database once")
//   node scripts/restoreBackup.js day-2026-11-28 --apply --into-live [--only albums,photos]
//       REPLACES those collections in the live database. Can't be undone: take a fresh backup first.
// On the server: sudo docker compose -f /opt/momento/Server/deploy/docker-compose.yml exec api node scripts/restoreBackup.js …
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import mongoose from 'mongoose';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const [folder] = args.filter((a, i) => !a.startsWith('--') && !['--only', '--into'].includes(args[i - 1]));
const apply = flag('--apply'), intoLive = flag('--into-live'), into = value('--into');
const only = value('--only') ? new Set(value('--only').split(',')) : null;
const fail = (message) => { console.error(message); process.exit(1); };
if (!/^(day-\d{4}-\d{2}-\d{2}|day-[A-Z][a-z]{2}|month-\d{4}-\d{2})$/.test(folder || '')) {
  fail('Say which backup: day-YYYY-MM-DD (the last 14 days), or month-YYYY-MM. Example: node scripts/restoreBackup.js day-2026-11-28');
}
if (apply && !into && !intoLive) fail('Say where to restore: --into <spare database name> (safe), or --into-live (replaces the live data).');
if (into && intoLive) fail('Either --into <name> or --into-live, not both.');
if (into && !/^[A-Za-z0-9_-]{1,38}$/.test(into)) fail('--into needs a database name (letters, numbers, - and _).');

// ---- Reading the backup ----
let open;
if (process.env.BACKUP_BUCKET) {
  const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const id = process.env.BACKUP_READ_ACCESS_KEY_ID, secret = process.env.BACKUP_READ_SECRET_ACCESS_KEY;
  if (!id || !secret) fail('Set BACKUP_READ_ACCESS_KEY_ID and BACKUP_READ_SECRET_ACCESS_KEY (the read-only backup key) to read from BACKUP_BUCKET.');
  const s3 = new S3Client({ region: process.env.AWS_REGION || 'ap-southeast-2', credentials: { accessKeyId: id, secretAccessKey: secret } });
  open = async (key) => (await s3.send(new GetObjectCommand({ Bucket: process.env.BACKUP_BUCKET, Key: key }))).Body;
  console.log(`Reading from the backup bucket "${process.env.BACKUP_BUCKET}" with the read-only key.`);
} else {
  const { openPhoto } = await import('../src/services/storageService.js');
  open = openPhoto;
  console.log('Reading from the photo storage (BACKUP_BUCKET isn’t set).');
}
const read = async (key) => { const chunks = []; for await (const c of await open(key)) chunks.push(c); return Buffer.concat(chunks); };
// A collection's documents, 1,000 at a time, read a little at a time: a big one never has to fit in memory. (Only \n ends
// a line: people's text can have other line breaks in it)
async function eachBatch(name, use) {
  let batch = [], rest = '', n = 0;
  const add = async (line) => { batch.push(EJSON.parse(line, { relaxed: false })); n++; if (batch.length === 1000) { await use(batch); batch = []; } };
  await pipeline(await open(`backups/${folder}/${name}.jsonl.gz`), zlib.createGunzip(), async (chunks) => {
    const text = new StringDecoder('utf8');
    for await (const chunk of chunks) {
      const lines = (rest + text.write(chunk)).split('\n');
      rest = lines.pop();
      for (const line of lines) await add(line);
    }
    if (rest) await add(rest);
  });
  if (batch.length) await use(batch);
  return n;
}

await mongoose.connect(process.env.MONGODB_URI, into ? { dbName: into } : {});
const db = mongoose.connection.db;
const live = mongoose.connection.getClient().db().databaseName;
if (into && db.databaseName === live) fail(`"${into}" is the live database. Choose another name.`);
if (into && (await db.listCollections({}, { nameOnly: true }).toArray()).length) fail(`The database "${into}" isn't empty. Choose an unused name (or drop it first).`);

const { EJSON } = mongoose.mongo.BSON;
const info = JSON.parse((await read(`backups/${folder}/_info.json`).catch(() => Buffer.from('null'))).toString() || 'null');
if (!info) fail(`No backup found in backups/${folder}/ (its _info.json is missing).`);
console.log(`Backup from ${info.at}: ${info.collections.length} collections, ${info.documents} documents`
  + (apply ? `  (RESTORING into ${into ? `the spare database "${into}"` : `the LIVE database "${db.databaseName}"`})` : '  (dry run)'));
const counts = {};
for (const name of info.collections) {
  if (only && !only.has(name)) continue;
  // Read to the end once first, so a damaged file is noticed before anything is replaced
  try { counts[name] = await eachBatch(name, async () => {}); }
  catch (err) { fail(`The backup of "${name}" is damaged, so nothing was changed: ${err.message}`); }
  console.log(`  ${name.padEnd(28)} ${counts[name]} documents`);
}
for (const name of apply ? Object.keys(counts) : []) {
  const coll = db.collection(name);
  if (intoLive) await coll.deleteMany({});
  await eachBatch(name, (docs) => coll.insertMany(docs, { ordered: false }));
}

// ---- Checking: every collection has as many documents as the backup ----
if (apply && flag('--check')) {
  let bad = 0, total = 0;
  for (const [name, want] of Object.entries(counts)) {
    const got = await db.collection(name).countDocuments();
    total += got;
    if (got !== want) { bad++; console.log(`  MISMATCH ${name}: ${got} in the database, ${want} in the backup`); }
  }
  const expected = only ? Object.values(counts).reduce((a, b) => a + b, 0) : info.documents;
  console.log(bad || total !== expected ? `Restore check FAILED (${bad} collection(s) differ; ${total} of ${expected} documents).`
    : `Restore check passed: all ${Object.keys(counts).length} collections, ${total} documents, match the backup.`);
  if (bad || total !== expected) process.exitCode = 1;
}
if (apply && into && flag('--drop')) { await db.dropDatabase(); console.log(`The spare database "${into}" was deleted.`); }
console.log(apply ? 'Done.' : 'Nothing changed. Add --apply --into <spare database> to restore.');
await mongoose.disconnect();
