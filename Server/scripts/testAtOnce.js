// Requests at the same moment, and access that has ended (audit BE-07, 11, 12). Local only: an in-memory database and a
// temporary folder.
// Usage (from Server/): node scripts/testAtOnce.js
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
const realFetch = globalThis.fetch;
const dir = await mkdtemp(path.join(os.tmpdir(), 'momento-at-once-'));
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-at-once', UPLOAD_DIR: dir });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Album } = await import('../src/models/Album.js');
const { Membership } = await import('../src/models/Membership.js');
const { Photo } = await import('../src/models/Photo.js');
const { Group } = await import('../src/models/Group.js');
const { GroupMember } = await import('../src/models/GroupMember.js');
const { GameRound, GameEntry, ContestEntry } = await import('../src/models/Game.js');
const rk = await import('../src/services/rekognitionService.js');
rk.useDetector(async () => []); rk.useAgeDetector(async () => []);
await Promise.all([GameEntry.init(), ContestEntry.init()]);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
};
const password = 'violet-harbour-93-kettle';
const mk = (email, extra) => User.create({ name: 'Test', email, passwordHash: bcrypt.hashSync(password, 4), emailVerified: true, ...extra });
const send = async (method, path, body, headers = {}) => {
  const r = await realFetch(origin + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], body: await r.json().catch(() => null) };
};
const login = async (email, pw = password) => (await send('POST', '/api/auth/login', { email, password: pw })).cookie;

const host = await mk('host@example.invalid'), guest = await mk('guest@example.invalid');
const cookie = await login(guest.email), hostCookie = await login(host.email);
let codes = 0;
const mkAlbum = async (extra) => Album.create({ name: 'Party', date: '2026-12-26', code: 'ATNCE' + String(10 + codes++), host: host._id, kind: 'event',
  startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 3600000), ...extra }).then(async (a) => { await Membership.create({ album: a._id, user: host._id, role: 'host' }); return a; });
const album = await mkAlbum();
await Membership.create({ album: album._id, user: guest._id, role: 'guest' });
const mkPhoto = (extra) => Photo.create({ album: album._id, uploader: guest._id, storageKey: `photos/${crypto.randomUUID()}.jpg`, originalName: 'a.jpg', mimeType: 'image/jpeg', size: 10, ...extra });
const mkRound = (type, settings) => GameRound.create({ album: album._id, createdBy: host._id, type, title: 'Game', status: 'live', startedAt: new Date(), settings });
const times = (k, fn) => Promise.all(Array.from({ length: k }, (_, i) => fn(i)));

console.log('Reactions');
await check('20 at the same moment leave one', async () => {
  const p = await mkPhoto();
  await times(20, (i) => send('POST', `/api/photos/${p.id}/reaction`, { emoji: ['🔥', '😍'][i % 2] }, { cookie }));
  assert.equal((await Photo.findById(p._id)).reactions.length, 1);
});
await check('switching and taking back still work, for each person', async () => {
  const p = await mkPhoto(), url = `/api/photos/${p.id}/reaction`;
  await send('POST', url, { emoji: '🔥' }, { cookie });
  await send('POST', url, { emoji: '🔥' }, { cookie: hostCookie });
  assert.deepEqual((await send('POST', url, { emoji: '😍' }, { cookie })).body, { reactions: { '🔥': 1, '😍': 1 }, reaction: '😍' });
  assert.deepEqual((await send('POST', url, { emoji: null }, { cookie })).body, { reactions: { '🔥': 1 }, reaction: null });
});

console.log('Game entries: the limit holds');
await check('photo battle: 8 at once, 2 allowed', async () => {
  const round = await mkRound('battle', { maxEntries: 2 });
  const photos = await times(8, () => mkPhoto());
  const r = await times(8, (i) => send('POST', `/api/albums/${album.id}/games/${round.id}/entries`, { photo: photos[i].id }, { cookie }));
  assert.equal(await GameEntry.countDocuments({ round: round._id }), 2);
  assert.equal(r.filter((x) => x.body.code === 'GAME_ENTRY_LIMIT').length, 6);
});
const enter = async (round, i) => {
  const file = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 20 * i, g: 120, b: 90 } } }).jpeg().toBuffer();
  const f = new FormData(); f.append('photo', new Blob([file]), 'a.jpg');
  const r = await realFetch(`${origin}/api/albums/${album.id}/games/${round.id}/submissions`, { method: 'POST', headers: { cookie }, body: f });
  return { status: r.status, body: await r.json() };
};
await check('competition: 4 at once, 1 allowed; taking it back frees the place', async () => {
  const round = await mkRound('contest', { maxEntries: 1, phase: 'entries', finalists: [], podium: [] });
  const r = await times(4, (i) => enter(round, i));
  assert.equal(await ContestEntry.countDocuments({ round: round._id }), 1);
  assert.equal(r.filter((x) => x.body.code === 'GAME_ENTRY_LIMIT').length, 3);
  const { id } = r.find((x) => x.status === 201).body;
  assert.equal((await send('DELETE', `/api/albums/${album.id}/games/${round.id}/submissions/${id}`, null, { cookie })).status, 200);
  assert.equal((await enter(round, 5)).status, 201);
});
await check('entries from before this fix still count towards the limit', async () => {
  const round = await mkRound('contest', { maxEntries: 2, phase: 'entries', finalists: [], podium: [] });
  await ContestEntry.collection.insertOne({ round: round._id, album: album._id, user: guest._id, key: 'temp-minigames/old.jpg' });
  await times(3, (i) => enter(round, i));
  assert.equal(await ContestEntry.countDocuments({ round: round._id }), 2);
});

console.log('Changing the password');
await check('one ticket changes it once, however many requests are sent', async () => {
  const u = await mk('ticket@example.invalid'), mine = await login(u.email), ticket = 'test-ticket-value';
  await User.updateOne({ _id: u._id }, { $set: { passwordChange: { ticketHash: crypto.createHash('sha256').update(ticket).digest('hex'), ticketExpiresAt: new Date(Date.now() + 60000), tries: 0 } } });
  const r = await times(5, (i) => send('POST', '/api/auth/password', { ticket, newPassword: `orchid-lantern-bay-${i}`, newPasswordAgain: `orchid-lantern-bay-${i}` }, { cookie: mine }));
  assert.equal(r.filter((x) => x.status === 200).length, 1, r.map((x) => x.status).join(' '));
});

console.log('The bin, after leaving or being removed');
const binned = (a) => mkPhoto({ album: a._id, deletedAt: new Date(), deletedBy: guest._id });
const restore = async (p) => (await send('POST', '/api/trash/restore', { photoIds: [p.id] }, { cookie })).body.restored;
await check('a guest who is still in the album restores their own photo', async () => assert.equal(await restore(await binned(album)), 1));
await check('someone who isn’t in the album any more can’t restore, but can still delete for good', async () => {
  const a = await mkAlbum({ removed: [guest._id] }), p = await binned(a);
  assert.equal(await restore(p), 0);
  assert.ok((await Photo.findById(p._id)).deletedAt);
  assert.equal((await send('POST', '/api/trash/restore', { all: true }, { cookie })).body.restored, 0);
  assert.equal((await send('POST', '/api/trash/purge', { photoIds: [p.id] }, { cookie })).body.purged, 1);
});
await check('through a friend group: restores while in the group, not after leaving it', async () => {
  const group = await Group.create({ name: 'Friends', owner: host._id });
  await GroupMember.create({ group: group._id, user: guest._id, role: 'member' });
  const a = await mkAlbum({ group: group._id });
  await Membership.create({ album: a._id, user: guest._id, role: 'guest', via: 'group' });
  assert.equal(await restore(await binned(a)), 1);
  await GroupMember.deleteOne({ group: group._id, user: guest._id });
  assert.equal(await restore(await binned(a)), 0);
});
await check('the host restores any photo in their album', async () => {
  const p = await binned(album);
  assert.equal((await send('POST', '/api/trash/restore', { photoIds: [p.id] }, { cookie: hostCookie })).body.restored, 1);
});

server.close();
await mongoose.disconnect();
await mongo.stop();
await rm(dir, { recursive: true, force: true });
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll at-once checks passed.');
process.exit(0);
