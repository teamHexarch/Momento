// Competition photos get the same safety steps as album photos (audit BE-03): the "pause uploads" switch, the
// banned-file check, the under-18 check, and a way for staff to remove one. Local only: an in-memory database, a
// temporary folder, and stand-ins for Rekognition.
// Usage (from Server/): node scripts/testContestSafety.js
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';

const dir = await mkdtemp(path.join(os.tmpdir(), 'momento-contest-'));
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', UPLOAD_DIR: dir, MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-contest' });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Album } = await import('../src/models/Album.js');
const { Membership } = await import('../src/models/Membership.js');
const { GameRound, ContestEntry } = await import('../src/models/Game.js');
const { Takedown } = await import('../src/models/Takedown.js');
const { Photo } = await import('../src/models/Photo.js');
const { SecuritySetting } = await import('../src/models/SecuritySetting.js');
const { forgetSwitches } = await import('../src/services/switches.js');
const { sha256 } = await import('../src/services/contentSafety.js');
const rk = await import('../src/services/rekognitionService.js');
const { withAdmin } = await import('./devModeTestKit.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};

const password = 'test-contest-safety-123';
const mk = (email) => User.create({ name: 'Test', email, passwordHash: bcrypt.hashSync(password, 4), emailVerified: true });
const login = async (u) => (await fetch(origin + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: u.email, password }) })).headers.get('set-cookie').split(';')[0];
const host = await mk('host@example.invalid'), guest = await mk('guest@example.invalid'), staffUser = await mk('staff@example.invalid');
const album = await Album.create({ name: 'Party', date: '2026-12-26', code: 'CNTST26', host: host._id, kind: 'event',
  startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000) });
await Membership.create({ album: album._id, user: guest._id, role: 'guest' });
const newRound = () => GameRound.create({ album: album._id, createdBy: host._id, type: 'contest', title: 'Best dance', status: 'live', startedAt: new Date(),
  settings: { maxEntries: 3, phase: 'entries', finalists: [], podium: [] } });
const cookie = await login(guest), hostCookie = await login(host), staff = await withAdmin(origin, await login(staffUser));

let shade = 0;
const picture = () => sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 10 + 9 * shade++, g: 120, b: 90 } } }).jpeg().toBuffer();
const enter = async (round, file) => {
  const f = new FormData();
  f.append('photo', new Blob([file]), 'dance.jpg');
  const r = await fetch(`${origin}/api/albums/${album.id}/games/${round.id}/submissions`, { method: 'POST', headers: { cookie }, body: f });
  return { status: r.status, body: await r.json() };
};
const takedown = async (id, who, body = { reason: 'abuse', notice: 'test' }) => {
  const r = await fetch(`${origin}/api/admin/contest-entries/${id}/takedown`, { method: 'POST', headers: { cookie: who, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const files = async () => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((d) => d.isFile() && !d.name.startsWith('.')).length;
// Refused means: the expected answer, no entry, and no file left behind
const refused = async (round, file, status, code) => {
  const before = await files();
  const r = await enter(round, file);
  assert.deepEqual([r.status, r.body.code], [status, code]);
  assert.equal(await ContestEntry.countDocuments({ round: round._id }), 0);
  assert.equal(await files(), before);
};
const SWIM = [{ name: 'Swimwear or Underwear', parent: 'Swimwear or Underwear', confidence: 90 }];   // level 25
const ADULTS = [{ low: 24, high: 32 }], YOUNG = [{ low: 13, high: 19 }];
rk.useDetector(async () => []); rk.useAgeDetector(async () => ADULTS);

console.log('Competition photos: the same safety steps as album photos');
await check('an ordinary photo is accepted, and its fingerprint kept', async () => {
  const round = await newRound(), file = await picture();
  const r = await enter(round, file);
  assert.equal(r.status, 201);
  assert.equal((await ContestEntry.findById(r.body.id).lean()).hash, sha256(file));
});
await check('uploads paused: refused', async () => {
  await SecuritySetting.updateOne({ _id: 'switches' }, { $set: { uploadsPaused: true } }, { upsert: true }); forgetSwitches();
  try { await refused(await newRound(), await picture(), 503, 'paused'); }
  finally { await SecuritySetting.updateOne({ _id: 'switches' }, { $set: { uploadsPaused: false } }); forgetSwitches(); }
});
await check('a file staff took down: refused', async () => {
  const file = await picture();
  await Takedown.create({ hash: sha256(file), reason: 'abuse' });
  await refused(await newRound(), file, 422, 'removed-content');
});
await check('taken down while it was being checked: refused, nothing kept', async () => {
  const file = await picture();
  rk.useDetector(async () => { await Takedown.create({ hash: sha256(file), reason: 'abuse' }); return []; });
  await refused(await newRound(), file, 422, 'removed-content');
});
await check('level 25 with adults: accepted', async () => {
  rk.useDetector(async () => SWIM);
  assert.equal((await enter(await newRound(), await picture())).status, 201);
});
await check('level 25 with someone who may be under 18: refused', async () => {
  rk.useDetector(async () => SWIM); rk.useAgeDetector(async () => [...ADULTS, ...YOUNG]);
  await refused(await newRound(), await picture(), 422, 'may-be-minor');
});
await check('level 75 stays out of competitions under the PR 54 policy', async () => {
  rk.useDetector(async () => [{ name: 'Sexual Situations', confidence: 90 }]);
  rk.useAgeDetector(async () => ADULTS);
  await refused(await newRound(), await picture(), 422, 'too-suggestive');
});
await check('the age check can’t answer: refused, never let through', async () => {
  rk.useDetector(async () => SWIM); rk.useAgeDetector(async () => { throw new Error('stand-in failure'); });
  await refused(await newRound(), await picture(), 503, 'check-unavailable');
});
await check('an everyday photo (level 0) of someone young: accepted, as in albums', async () => {
  rk.useDetector(async () => []); rk.useAgeDetector(async () => YOUNG);
  assert.equal((await enter(await newRound(), await picture())).status, 201);
});
rk.useDetector(async () => []); rk.useAgeDetector(async () => ADULTS);

console.log('Staff can remove a competition photo');
await check('staff only: a guest and the host get 404, and the entry stays', async () => {
  const { body } = await enter(await newRound(), await picture());
  assert.equal((await takedown(body.id, cookie)).status, 404);
  assert.equal((await takedown(body.id, hostCookie)).status, 404);
  assert.ok(await ContestEntry.exists({ _id: body.id }));
});
await check('removed with its files, and the same file is refused afterwards', async () => {
  const round = await newRound(), file = await picture(), before = await files();
  const { body } = await enter(round, file);
  assert.equal(await files(), before + 2);
  assert.equal((await takedown(body.id, staff)).status, 200);
  await refused(round, file, 422, 'removed-content');
  assert.equal(await files(), before);
  assert.equal((await takedown(body.id, staff)).status, 404, 'already gone');
});
await check('a reason is required', async () => {
  const { body } = await enter(await newRound(), await picture());
  assert.equal((await takedown(body.id, staff, {})).status, 400);
  assert.ok(await ContestEntry.exists({ _id: body.id }));
});
await check('three copyright takedowns suspend the uploader, as for album photos', async () => {
  const uploader = await mk('strikes@example.invalid');
  for (let i = 1; i <= 3; i++) {
    const e = await ContestEntry.create({ round: new mongoose.Types.ObjectId(), album: album._id, user: uploader._id, key: 'temp-minigames/none.jpg', hash: 'h' + i });
    assert.deepEqual((await takedown(e.id, staff, { reason: 'copyright' })).body, { removed: 1, strikes: i, suspended: i === 3 });
  }
  assert.ok((await User.findById(uploader._id)).suspendedAt);
});
await check('an entry from before fingerprints were kept can still be removed', async () => {
  const e = await ContestEntry.create({ round: new mongoose.Types.ObjectId(), album: album._id, user: guest._id, key: 'temp-minigames/old.jpg' });
  assert.equal((await takedown(e.id, staff)).status, 200);
  assert.equal(await ContestEntry.exists({ _id: e._id }), null);
});
await check('taking down an album photo also removes the same file from competitions', async () => {
  const file = await picture();
  const { body } = await enter(await newRound(), file);
  const photo = await Photo.create({ album: album._id, uploader: guest._id, storageKey: 'photos/none.jpg', hash: sha256(file), originalName: 'a.jpg', mimeType: 'image/jpeg', size: file.length });
  const r = await fetch(`${origin}/api/admin/photos/${photo.id}/takedown`, { method: 'POST', headers: { cookie: staff, 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'abuse' }) });
  assert.equal(r.status, 200);
  assert.equal(await ContestEntry.exists({ _id: body.id }), null);
});
// Suspected illegal content is kept as evidence, not just deleted
const hold = (path, who, body = { reason: 'police-request', note: 'test' }) => fetch(`${origin}/api/admin/${path}/legal-hold`, { method: 'POST', headers: { cookie: who, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const { LegalHold } = await import('../src/models/LegalHold.js');
await check('legal hold on a competition photo: a copy is kept, the entry goes, the file is refused afterwards', async () => {
  const round = await newRound(), file = await picture();
  const { body } = await enter(round, file);
  assert.equal((await hold('contest-entries/' + body.id, cookie)).status, 404);
  assert.ok(await ContestEntry.exists({ _id: body.id }));
  const r = await hold('contest-entries/' + body.id, staff);
  assert.equal(r.status, 201);
  const kept = await LegalHold.findById((await r.json()).hold);
  assert.equal(kept.kind, 'contest-entry');
  assert.equal(String(kept.uploader), guest.id);
  assert.ok((await readdir(dir, { recursive: true })).some((f) => f.includes(String(kept._id))));
  assert.equal(await ContestEntry.exists({ _id: body.id }), null);
  assert.ok(await Takedown.exists({ hash: sha256(file) }));
  assert.ok((await User.findById(guest._id)).suspendedAt);
  await User.updateOne({ _id: guest._id }, { $set: { suspendedAt: null } });
});
await check('legal hold on an album photo also removes the same file from competitions', async () => {
  const file = await picture();
  const { body } = await enter(await newRound(), file);
  assert.ok(body.id);
  const { saveFile } = await import('../src/services/storageService.js');
  await saveFile('photos/held.jpg', file, 'image/jpeg');
  const photo = await Photo.create({ album: album._id, uploader: guest._id, storageKey: 'photos/held.jpg', hash: sha256(file), originalName: 'a.jpg', mimeType: 'image/jpeg', size: file.length });
  assert.equal((await hold('photos/' + photo.id, staff)).status, 201);
  assert.equal(await ContestEntry.exists({ _id: body.id }), null);
});

server.close();
await mongoose.disconnect();
await mongo.stop();
await rm(dir, { recursive: true, force: true });
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll competition safety checks passed.');
process.exit(0);
