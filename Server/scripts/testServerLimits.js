// The server under load, after a restart and when it fails (audit BE-13, 14, 15). Local only: an in-memory database, a
// temporary folder, emails printed, and alerts sent to this script instead of a real webhook.
// Usage (from Server/): node scripts/testServerLimits.js
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
const realFetch = globalThis.fetch;
const dir = await mkdtemp(path.join(os.tmpdir(), 'momento-limits-'));
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated-limits', UPLOAD_DIR: dir });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Album } = await import('../src/models/Album.js');
const { Membership } = await import('../src/models/Membership.js');
const { Photo } = await import('../src/models/Photo.js');
const { Group } = await import('../src/models/Group.js');
const { GroupMember } = await import('../src/models/GroupMember.js');
const { RateCount } = await import('../src/models/RateCount.js');
const { ErrorLog } = await import('../src/models/ErrorLog.js');
const zips = await import('../src/services/zipService.js');
const { saveFile } = await import('../src/services/storageService.js');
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
const cookie = await login(host.email), guestCookie = await login(guest.email);
let codes = 0;
const mkAlbum = (extra) => Album.create({ name: 'Album ' + codes, date: '2026-12-26', code: 'LMTS' + String(100 + codes++), host: host._id, ...extra })
  .then(async (a) => { await Membership.create({ album: a._id, user: host._id, role: 'host' }); return a; });

console.log('Big answers');
await check('an album without a limit answers one page of 500, and says where the next starts', async () => {
  const album = await mkAlbum();
  await Photo.insertMany(Array.from({ length: 620 }, (_, i) => ({ album: album._id, uploader: host._id, storageKey: `photos/${i}.jpg`, originalName: `${i}.jpg`, mimeType: 'image/jpeg', size: 1 })));
  const one = (await send('GET', `/api/albums/${album.id}`, null, { cookie })).body;
  assert.equal(one.photos.length, 500);
  assert.equal(one.total, 620);
  const two = (await send('GET', `/api/albums/${album.id}?before=${one.nextBefore}`, null, { cookie })).body;
  assert.equal(new Set([...one.photos, ...two.photos].map((p) => p.id)).size, 620);
  assert.equal(two.nextBefore, null);
});
const groupQueries = async (who) => {
  let n = 0;
  mongoose.set('debug', () => { n++; });
  const r = await send('GET', '/api/groups', null, { cookie: who });
  mongoose.set('debug', false);
  return { n, groups: r.body.groups };
};
const mkGroups = async (k) => {
  for (let i = 0; i < k; i++) {
    const g = await Group.create({ name: 'Group ' + i, owner: host._id, inviteCode: `TESTCODE${codes}${i}` });
    await GroupMember.create([{ group: g._id, user: host._id, role: 'owner' }, { group: g._id, user: guest._id, role: 'member' }]);
    await mkAlbum({ group: g._id });
  }
};
await check('the groups list asks the database as often for 12 groups as for 2, with the same answer as one group alone', async () => {
  await mkGroups(2);
  await groupQueries(cookie);   // (the first request also does some start-up work)
  const few = await groupQueries(cookie);
  await mkGroups(10);
  const many = await groupQueries(cookie);
  assert.equal(many.groups.length, 12);
  // (3 to spare: other work of the server's may fall in the same moment. It used to be 10 more for each group)
  assert.ok(many.n <= few.n + 3, `${few.n} questions for 2 groups, ${many.n} for 12`);
  for (const g of many.groups) {
    assert.equal(g.members.length, 2); assert.equal(g.albums.length, 1); assert.equal(g.role, 'owner'); assert.ok(g.inviteCode);
    assert.deepEqual(g, (await send('GET', `/api/groups/${g.id}`, null, { cookie })).body.group);
  }
  const theirs = await groupQueries(guestCookie);
  assert.ok(theirs.groups.every((g) => g.role === 'member' && !g.removed && g.members.find((m) => m.you).name === 'You'));
});

console.log('After a restart');
await check('join, preview and new-album counts are in the database', async () => {
  await RateCount.deleteMany({});
  await send('POST', '/api/albums/join', { code: 'NOTREAL' }, { cookie });
  await send('GET', '/api/albums/preview/NOTREAL');
  await send('POST', '/api/albums', { name: 'New', date: '2026-12-26' }, { cookie });
  await send('POST', `/api/albums/${(await mkAlbum()).id}/photos`, {}, { cookie });
  const names = new Set((await RateCount.find({}).lean()).map((r) => r._id.split(':')[0]));
  for (const name of ['album-join', 'album-preview', 'album-preview-miss', 'album-create', 'album-create-day', 'album-upload']) assert.ok(names.has(name), `${name} missing from ${[...names]}`);
});
await check('wrong codes are still stopped after 15', async () => {
  await RateCount.deleteMany({});
  const got = [];
  for (let i = 0; i < 16; i++) got.push((await send('GET', '/api/albums/preview/NOTREAL')).status);
  assert.deepEqual(got.slice(-2), [404, 429]);
});
const zipOf = async (status, extra) => {
  const album = await mkAlbum(), photos = [];
  for (let i = 0; i < 3; i++) {
    const storageKey = `photos/${album.id}-${i}.jpg`;
    await saveFile(storageKey, Buffer.from(`picture ${i}`), 'image/jpeg');
    photos.push(await Photo.create({ album: album._id, uploader: host._id, storageKey, originalName: 'a.jpg', mimeType: 'image/jpeg', size: 9 }));
  }
  await Membership.create({ album: album._id, user: guest._id, role: 'guest', hidden: [photos[2]._id] });
  return zips.ZipFile.create({ album: album._id, user: guest._id, token: 'test' + codes, name: 'a.zip', status, expiresAt: new Date(Date.now() + 86400000), ...extra });
};
const settled = async (z) => { await zips.idle(); return zips.ZipFile.findById(z._id).lean(); };
await check('a zip that was waiting, or half made, is made after all, without the photos that person hid', async () => {
  const waiting = await zipOf('queued'), half = await zipOf('building');
  await zips.resumeZips();
  for (const z of [waiting, half]) {
    const now = await settled(z);
    assert.deepEqual([now.status, now.photos], ['ready', 2]);
    const file = (await readdir(dir, { recursive: true })).find((f) => f.includes(now.token));
    const bytes = await readFile(path.join(dir, file));
    assert.equal(bytes.subarray(0, 2).toString(), 'PK');
    assert.ok(bytes.includes('0001.jpg') && bytes.includes('picture 1') && !bytes.includes('picture 2'));
  }
});
await check('one that keeps stopping the server is given up after 2 more tries', async () => {
  const z = await zipOf('building', { resumed: 2 });
  await zips.resumeZips();
  assert.equal((await settled(z)).status, 'failed');
});
await check('someone removed from the album since then doesn’t get theirs', async () => {
  const z = await zipOf('queued');
  await Membership.deleteOne({ album: z.album, user: guest._id });
  await zips.resumeZips();
  assert.equal((await settled(z)).status, 'failed');
});

await check('a resumed zip omits both previously and currently hidden photos', async () => {
  const z = await zipOf('building');
  const first = await Photo.findOne({ album: z.album }).sort({ storageKey: 1 });
  await zips.ZipFile.updateOne({ _id: z._id }, { hidden: [first._id] });
  await zips.resumeZips();
  const result = await settled(z);
  assert.deepEqual([result.status, result.photos], ['ready', 1]);
});
await check('a removed member cannot receive a resumed zip even with a stale membership', async () => {
  const z = await zipOf('queued', { hidden: [] });
  await Album.updateOne({ _id: z.album }, { $addToSet: { removed: guest._id } });
  await zips.resumeZips();
  assert.equal((await settled(z)).status, 'failed');
});
await check('a zip already attempted three times will not be built again', async () => {
  const z = await zipOf('building', { tries: 3, hidden: [] });
  await zips.resumeZips();
  assert.equal((await settled(z)).status, 'failed');
});

console.log('Errors');
await check('a kept error has no email address or token in it', async () => {
  const { errorHandler } = await import('../src/middleware/errorHandler.js');
  const err = new Error('could not reach someone.private@example.invalid with token=abcdef123456');
  await new Promise((done) => errorHandler(err, { id: 'test-ref', method: 'GET', originalUrl: '/api/x?y=1' }, { headersSent: false, status() { return this; }, json: done }, () => {}));
  let row;
  for (let i = 0; i < 50 && !row; i++) { row = await ErrorLog.findOne({ requestId: 'test-ref' }).lean(); await new Promise((r) => setTimeout(r, 20)); }
  assert.ok(row);
  for (const text of [row.message, row.stack]) { assert.ok(!text.includes('someone.private')); assert.ok(!text.includes('abcdef123456')); assert.ok(text.includes('could not reach')); }
});
await check('an uncaught error is logged, reported, and stops the process', async () => {
  const got = [];
  const hook = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }).on('end', () => { got.push(b); res.end('ok'); }); });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const code = "const { watchForCrashes } = await import('./src/services/crashGuard.js'); watchForCrashes(); setInterval(() => {}, 1000); setTimeout(() => { throw new Error('test crash for someone.private@example.invalid'); }, 10);";
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, SECURITY_ALERT_EMAIL: '', SECURITY_ALERT_WEBHOOK: `http://127.0.0.1:${hook.address().port}/` } });
  let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  const timer = setTimeout(() => child.kill(), 20000);
  const exit = await new Promise((r) => child.on('exit', r)); clearTimeout(timer); hook.close();
  assert.equal(exit, 1);
  assert.match(out, /Uncaught exception/);
  assert.equal(got.length, 1, 'one alert, got ' + got.length + ': ' + out.slice(0, 300));
  assert.ok(!got[0].includes('someone.private') && got[0].includes('test crash'));
});

server.close();
await mongoose.disconnect();
await mongo.stop();
await rm(dir, { recursive: true, force: true });
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll server limit checks passed.');
process.exit(0);
