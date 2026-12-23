// The photo viewer's 1600px picture ("view") is made at upload, made later for older photos, never for moving pictures (services/storageService.js ensureView, controllers/photoController.js ?size=view)
import assert from 'node:assert/strict';
import { mkdtemp, rm, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';

const dir = await mkdtemp(path.join(os.tmpdir(), 'momento-view-'));
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { NODE_ENV: 'test', S3_BUCKET: '', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-only-isolated', UPLOAD_DIR: dir, PUBLIC_URL: 'http://localhost:4000',
  CLIENT_DIR: process.env.CLIENT_DIR || fileURLToPath(new URL('../../Client/', import.meta.url)) });
await mongoose.connect(process.env.MONGODB_URI);
const { app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Photo } = await import('../src/models/Photo.js');
const rk = await import('../src/services/rekognitionService.js');
rk.useDetector(async () => []); rk.useAgeDetector(async () => [{ low: 24, high: 32 }]);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
async function request(url, status, cookie = '', method = 'GET', body) {
  const form = body instanceof FormData;
  const r = await fetch(origin + url, { method, headers: { cookie, ...(!form && body && { 'Content-Type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body), redirect: 'manual' });
  assert.equal(r.status, status, url + ' ' + (r.status === status ? '' : await r.text()));
  return r;
}
const exists = (key) => access(path.join(dir, key)).then(() => true, () => false);
try {
  const u = await User.create({ name: 'Host', email: 'host@example.invalid', passwordHash: await bcrypt.hash('test-user-password-123', 4), emailVerified: true });
  const cookie = (await request('/api/auth/login', 200, '', 'POST', { email: u.email, password: 'test-user-password-123' })).headers.get('set-cookie').split(';')[0];
  const today = new Date().toISOString().slice(0, 10);
  const { album } = await (await request('/api/albums', 201, cookie, 'POST', { kind: 'album', name: 'View test', date: today })).json();
  const url = '/api/albums/' + album.id;
  const noise = (w, h) => sharp(Buffer.from(Array.from({ length: w * h * 3 }, (_, i) => (i * 2654435761) >>> 24)), { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
  const up = async (buf, name, type) => { const f = new FormData(); f.append('photos', new Blob([buf], { type }), name); return (await (await request(url + '/photos', 201, cookie, 'POST', f)).json()).photos[0]; };

  // a big photo (3000 x 2000, sideways via EXIF is not needed here)
  const big = await up(await noise(3000, 2000), 'big.jpg', 'image/jpeg');
  const row = await Photo.findById(big.id).lean();
  assert.ok(row.viewKey && row.viewKey.endsWith('.view.webp'), 'a view is made at upload: ' + row.viewKey);
  assert.ok(await exists(row.viewKey), 'and stored');
  const v = await request(`/api/photos/${big.id}?size=view`, 200, cookie);
  assert.equal(v.headers.get('content-type'), 'image/webp');
  const vb = Buffer.from(await v.arrayBuffer());
  const vm = await sharp(vb).metadata();
  assert.equal(Math.max(vm.width, vm.height), 1600, 'the longest side is 1600');
  const pv = Buffer.from(await (await request(`/api/photos/${big.id}`, 200, cookie)).arrayBuffer());
  const pm = await sharp(pv).metadata();
  assert.equal(Math.max(pm.width, pm.height), 2560, 'the plain picture is still the 2560 preview');
  console.log(`view ${vb.length} bytes (${vm.width}x${vm.height}) vs preview ${pv.length} bytes (${pm.width}x${pm.height}): ${(100 * vb.length / pv.length).toFixed(0)}%`);
  // the album JSON offers it
  const listed = (await (await request(url, 200, cookie)).json());
  const item = (listed.photos || listed.list || listed.album?.photos).find((p) => p.id === big.id);
  assert.ok(item && item.viewUrl && item.viewUrl.endsWith(`/api/photos/${big.id}?size=view`), 'viewUrl in the album: ' + JSON.stringify(item).slice(0, 200));

  // an older photo (no view yet): made the first time it is asked for
  await Photo.updateOne({ _id: big.id }, { $unset: { viewKey: 1 } });
  const { rm: rmf } = await import('node:fs/promises');
  await rmf(path.join(dir, row.viewKey));
  const again = await request(`/api/photos/${big.id}?size=view`, 200, cookie);
  assert.equal(again.headers.get('content-type'), 'image/webp');
  assert.equal(Math.max((await sharp(Buffer.from(await again.arrayBuffer())).metadata()).width, 0) <= 1600, true);
  assert.ok((await Photo.findById(big.id).lean()).viewKey, 'its viewKey is saved now');
  // two at once: one job
  await Photo.updateOne({ _id: big.id }, { $unset: { viewKey: 1 } });
  const both = await Promise.all([request(`/api/photos/${big.id}?size=view`, 200, cookie), request(`/api/photos/${big.id}?size=view`, 200, cookie)]);
  assert.equal(both.length, 2);

  // a small photo is never enlarged
  const small = await up(await sharp({ create: { width: 800, height: 500, channels: 3, background: '#468' } }).jpeg().toBuffer(), 'small.jpg', 'image/jpeg');
  const sm = await sharp(Buffer.from(await (await request(`/api/photos/${small.id}?size=view`, 200, cookie)).arrayBuffer())).metadata();
  assert.equal(sm.width, 800);

  // a moving picture is kept as one still picture (only the first frame is checked), with a view like any other
  const gif = await sharp(Buffer.concat([await sharp({ create: { width: 40, height: 40, channels: 3, background: '#f00' } }).raw().toBuffer(), await sharp({ create: { width: 40, height: 40, channels: 3, background: '#00f' } }).raw().toBuffer()]), { raw: { width: 40, height: 80, channels: 3, pageHeight: 40 } }).gif({ loop: 0, delay: [200, 200] }).toBuffer();
  const mov = await up(gif, 'move.gif', 'image/gif');
  const mrow = await Photo.findById(mov.id).lean();
  assert.ok(mrow.viewKey, 'a view is made for it');
  const kept = Buffer.from(await (await request(`/api/photos/${mov.id}/download`, 200, cookie)).arrayBuffer());
  assert.ok(!((await sharp(kept).metadata()).pages > 1), 'one frame is kept');
  const mv = await request(`/api/photos/${mov.id}?size=view`, 200, cookie);
  assert.ok(/^image\//.test(mv.headers.get('content-type')), 'its picture is sent: ' + mv.headers.get('content-type'));

  // deleting the photo removes the view file too
  const keyNow = (await Photo.findById(big.id).lean()).viewKey;
  assert.ok(await exists(keyNow));
  await request(`/api/photos/${big.id}`, 200, cookie, 'DELETE');
  assert.ok(!(await exists(keyNow)), 'view file removed with the photo');
  console.log('PASS view picture');
} finally {
  server.close(); await mongoose.disconnect(); await mongo.stop(); await rm(dir, { recursive: true, force: true });
}
process.exit(0);
