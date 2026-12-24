import zlib from 'node:zlib';

// Removes where a photo was taken (GPS) and anything hidden from an uploaded original. The picture itself is never
// touched: "download the original" has the same pixels, quality, colours, camera details and orientation.
//
// - Location: phones write the exact spot, often someone's home, and every member of an album can download originals.
//   The GPS part of the EXIF is emptied in place, and XMP location tags are blanked, keeping every length the same.
// - Hidden data (audit M6): only the picture and what's needed to show it are kept. Gone are anything after its end
//   (a phone's "motion photo" video, with its own location; a second picture, which includes the brightness layer of
//   an HDR JPEG) and extra parts inside it (embedded copies, comments, unknown blocks). None of that is ever
//   seen by the nudity check. A photo without any of it stays byte for byte the same.
//   HEIC/AVIF: extra pictures that are a proper part of the file (depth, HDR layers) stay.

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

// Empties the GPS directory of the TIFF/EXIF block that starts at `t` (ending before `end`).
// Returns true when there was location to remove. Anything that doesn't look like real EXIF is left alone.
// loose: camera RAW variants of TIFF (Olympus ORF, Panasonic RW2) use another number than 42 in the header.
// gpsAtRoot: the first directory IS the GPS directory (Canon CR3's CMT4 box).
function emptyGps(buf, t, end, { loose = false, gpsAtRoot = false } = {}) {
  if (t < 0 || t + 8 > end) return false;
  const order = buf.toString('latin1', t, t + 2);
  const le = order === 'II';
  if (!le && order !== 'MM') return false;
  const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  if (!loose && u16(t + 2) !== 42) return false;
  if (gpsAtRoot) return clearGpsDir(buf, t, t + u32(t + 4), end, u16, u32);
  const ifd0 = t + u32(t + 4);
  if (ifd0 + 2 > end) return false;
  const n = u16(ifd0);
  if (n > 1000 || ifd0 + 2 + n * 12 > end) return false;
  let removed = false;
  for (let i = 0; i < n; i++) {
    const e = ifd0 + 2 + i * 12;
    const tag = u16(e);
    if (PRIVATE_IFD0.has(tag)) blankEntry(buf, t, e, end, u16, u32);
    if (tag === 0x8769) blankPrivateIn(buf, t, t + u32(e + 8), end, u16, u32);   // the Exif directory
    if (tag !== 0x8825) continue;   // GPSInfo
    removed = clearGpsDir(buf, t, t + u32(e + 8), end, u16, u32) || removed;
  }
  // (a RAW file's further directories hold the picture itself)
  if (!loose) clearEmbedded(buf, t, ifd0 + 2 + n * 12, end, u16, u32);
  return removed;
}

// The small copy of the photo cameras put in the EXIF (its second directory, which `link` points to). Some editors leave
// the old one there after a crop. Zeroed, with the directory and the link to it.
const EMBEDDED = [[0x0201, 0x0202], [0x0111, 0x0117]];   // where it is and how long: as a JPEG, or uncompressed
function clearEmbedded(buf, t, link, end, u16, u32) {
  if (link + 4 > end) return;
  const d = t + u32(link);
  if (d === t) return;
  buf.fill(0, link, link + 4);
  if (d + 2 > end) return;
  const n = u16(d);
  if (n > 1000 || d + 2 + n * 12 > end) return;
  const value = new Map();
  for (let i = 0; i < n; i++) {
    const e = d + 2 + i * 12;
    value.set(u16(e), u16(e + 2) === 3 ? u16(e + 8) : u32(e + 8));
  }
  for (const [at, length] of EMBEDDED) {
    const off = t + (value.get(at) || 0), size = value.get(length) || 0;
    if (off > t && off + size <= end) buf.fill(0, off, off + size);
  }
  buf.fill(0, d, d + 2 + n * 12);
}

// Who took or owns the photo, and what identifies the camera: blanked like the location (since 2026-11-27, audit H2).
// Make, model, exposure, orientation and the date stay. IFD0: description, artist, copyright, Windows author/title/
// comment/keywords/subject. Exif directory: user comment, maker note (holds serial numbers), unique id, owner name,
// body and lens serial numbers.
const PRIVATE_IFD0 = new Set([0x010e, 0x013b, 0x8298, 0x9c9b, 0x9c9c, 0x9c9d, 0x9c9e, 0x9c9f]);
const PRIVATE_EXIF = new Set([0x9286, 0x927c, 0xa420, 0xa430, 0xa431, 0xa435]);
// Zeroes one entry's value (inside the entry when it's 4 bytes or less, else where it points), keeping every length
function blankEntry(buf, t, e, end, u16, u32) {
  const size = (TYPE_SIZE[u16(e + 2)] || 1) * u32(e + 4);
  if (size <= 4) { buf.fill(0, e + 8, e + 12); return; }
  const off = t + u32(e + 8);
  if (off >= t && off + size <= end) buf.fill(0, off, off + size);
}
function blankPrivateIn(buf, t, d, end, u16, u32) {
  if (d + 2 > end) return;
  const n = u16(d);
  if (n > 1000 || d + 2 + n * 12 > end) return;
  for (let i = 0; i < n; i++) {
    const e = d + 2 + i * 12;
    if (PRIVATE_EXIF.has(u16(e))) blankEntry(buf, t, e, end, u16, u32);
  }
}

// Empties the GPS directory at g (offsets inside it count from the TIFF start t)
function clearGpsDir(buf, t, g, end, u16, u32) {
  if (g + 2 > end) return false;
  const gn = u16(g);
  if (gn > 500 || g + 2 + gn * 12 + 4 > end) return false;
  // Each value stored outside its entry is zeroed, then the entries, leaving an empty directory
  for (let j = 0; j < gn; j++) {
    const ge = g + 2 + j * 12;
    const size = (TYPE_SIZE[u16(ge + 2)] || 1) * u32(ge + 4);
    if (size > 4) {
      const off = t + u32(ge + 8);
      if (off >= t && off + size <= end) buf.fill(0, off, off + size);
    }
  }
  buf.fill(0, g, g + 2 + gn * 12 + 4);   // count 0, no entries, no next directory
  return gn > 0;
}

// Blanks XMP location tags (exif:GPS…) between start and end, keeping the length
// Also blanks who made it and what identifies the camera (serial numbers, owner, creator, rights, contact details,
// person and face regions, location names); returns true only when there was GPS
const XMP_PRIVATE = '(?:exif(?:EX)?:GPS\\w*|aux:SerialNumber|aux:LensSerialNumber|aux:OwnerName|exifEX:BodySerialNumber|exifEX:LensSerialNumber|exifEX:CameraOwnerName|dc:creator|dc:rights|xmpRights:\\w+|photoshop:(?:AuthorsPosition|City|State|Country|Credit|Source|CaptionWriter)|Iptc4xmpCore:\\w+|Iptc4xmpExt:\\w+|mwg-rs:Regions|MP:RegionInfo|plus:\\w+)';
const XMP_ATTR_D = new RegExp(`(${XMP_PRIVATE}\\s*=\\s*")([^"]*)(")`, 'g');
const XMP_ATTR_S = new RegExp(`(${XMP_PRIVATE}\\s*=\\s*')([^']*)(')`, 'g');
const XMP_ELEMENT = new RegExp(`(<(${XMP_PRIVATE})\\b[^>]*>)([\\s\\S]*?)(<\\/\\2>)`, 'g');
// "This photo has a video": switched off, as the video is removed (galleries would offer to play it)
const XMP_MOTION = /(:(?:MotionPhoto|MicroVideo)(?:\s*=\s*["']|>))1/g;
function blankXmpGps(buf, start, end) {
  const text = buf.toString('latin1', start, end);
  const blank = (s) => ' '.repeat(s.length);
  const out = text
    .replace(XMP_ATTR_D, (m, a, v, b) => a + blank(v) + b)
    .replace(XMP_ATTR_S, (m, a, v, b) => a + blank(v) + b)
    .replace(XMP_ELEMENT, (m, open, tag, v, close) => open + blank(v) + close)
    .replace(XMP_MOTION, (m, open) => open + '0');
  if (out === text) return false;
  buf.write(out, start, 'latin1');
  return /exif(?:EX)?:GPS/.test(text);
}

const EXIF_HEADER = Buffer.from('Exif\0\0', 'latin1');
const isTiffAt = (buf, i) => i + 4 <= buf.length
  && ((buf[i] === 0x49 && buf[i + 1] === 0x49 && buf[i + 2] === 0x2a && buf[i + 3] === 0) || (buf[i] === 0x4d && buf[i + 1] === 0x4d && buf[i + 2] === 0 && buf[i + 3] === 0x2a));

const startsWith = (buf, at, text) => buf.toString('latin1', at, at + text.length) === text;

// Each function below walks one format, empties the private details, and calls keep(start, end) for every part that
// stays. It stops at the end of the picture, or at the first thing that isn't part of one.

// After the picture data has started, only these can follow: tables, another scan, line count, restart interval
const BETWEEN_SCANS = new Set([0xc4, 0xda, 0xdb, 0xdc, 0xdd]);
function jpeg(buf, keep) {
  let removed = false, scan = false, s = 2;
  keep(0, 2);
  for (;;) {
    // The next marker (inside picture data, FF 00 and the restart markers D0-D7 are data; FF FF is filling)
    let m = s, marker = 0;
    for (;;) {
      m = buf.indexOf(0xff, m);
      if (m === -1 || m + 1 >= buf.length) { if (scan) keep(s, buf.length); return removed; }
      marker = buf[m + 1];
      if (marker === 0xff) m++;
      else if (marker < 0x02 || (marker >= 0xd0 && marker <= 0xd7)) m += 2;
      else break;
    }
    if (scan) keep(s, m);   // picture data (before the first scan it's junk between the parts: left out)
    if (marker === 0xd9) { keep(m, m + 2); return removed; }
    if (marker === 0xd8 && !scan) { s = m + 2; continue; }
    const app = marker >= 0xe0 && marker <= 0xef, comment = marker === 0xfe;
    if (scan && !app && !comment && !BETWEEN_SCANS.has(marker)) return removed;
    if (m + 4 > buf.length) return removed;
    const body = m + 4, end = m + 2 + buf.readUInt16BE(m + 2);
    if (end < body || end > buf.length) return removed;
    let wanted = !app && !comment;
    if (marker === 0xe0) wanted = startsWith(buf, body, 'JFIF\0');
    if (marker === 0xe1 && startsWith(buf, body, 'Exif\0\0')) { wanted = true; removed = emptyGps(buf, body + 6, end) || removed; }
    if (marker === 0xe1 && startsWith(buf, body, 'http://ns.adobe.com/xap/1.0/\0')) { wanted = true; removed = blankXmpGps(buf, body, end) || removed; }
    if (marker === 0xe2) wanted = startsWith(buf, body, 'ICC_PROFILE\0');   // the colour profile
    if (marker === 0xee) wanted = startsWith(buf, body, 'Adobe');              // how the colours are stored
    if (wanted) keep(m, end);
    if (marker === 0xda) scan = true;
    s = end;
  }
}

// The picture, its colours, size and time, and an animation's frames (kept so it's noticed and made still)
const PNG_PARTS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'mDCV', 'cLLI', 'sBIT',
  'bKGD', 'hIST', 'pHYs', 'tIME', 'eXIf', 'acTL', 'fcTL', 'fdAT']);
function png(buf, keep) {
  let removed = false;
  keep(0, 8);
  for (let c = 8; c + 12 <= buf.length;) {
    const len = buf.readUInt32BE(c), type = buf.toString('latin1', c + 4, c + 8), data = c + 8, end = data + len;
    if (end + 4 > buf.length) break;
    // XMP in an uncompressed iTXt chunk; other texts are left out
    const isXmp = type === 'iTXt' && startsWith(buf, data, 'XML:com.adobe.xmp');
    if (type === 'eXIf') removed = emptyGps(buf, isTiffAt(buf, data) ? data : data + 6, end) || removed;
    if (isXmp) removed = blankXmpGps(buf, data, end) || removed;
    // PNG chunks carry a checksum of their type and data (private details may have changed even without GPS)
    if (type === 'eXIf' || isXmp) buf.writeUInt32BE(zlib.crc32(buf.subarray(c + 4, end)) >>> 0, end);
    if (isXmp || PNG_PARTS.has(type)) keep(c, end + 4);
    if (type === 'IEND') break;
    c = end + 4;
  }
  return removed;
}

const WEBP_PARTS = new Set(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP', 'EXIF', 'XMP ']);
function webp(buf, keep) {
  let removed = false, kept = 4;
  const seen = new Set(), stop = Math.min(buf.length, 8 + buf.readUInt32LE(4));
  keep(0, 12);
  for (let c = 12; c + 8 <= stop;) {
    const type = buf.toString('latin1', c, c + 4), len = buf.readUInt32LE(c + 4), data = c + 8, end = Math.min(stop, data + len);
    const next = Math.min(stop, data + len + (len & 1));
    if (type === 'EXIF') removed = emptyGps(buf, isTiffAt(buf, data) ? data : data + 6, end) || removed;
    if (type === 'XMP ') removed = blankXmpGps(buf, data, end) || removed;
    // One of each, except an animation's frames
    if (WEBP_PARTS.has(type) && (type === 'ANMF' || !seen.has(type))) { seen.add(type); keep(c, next); kept += next - c; }
    c = data + len + (len & 1);
  }
  if (8 + kept < stop) buf.writeUInt32LE(kept, 4);   // parts were left out: the size at the start says so
  return removed;
}

const GIF_APPS = new Set(['NETSCAPE2.0', 'ANIMEXTS1.0', 'ICCRGBG1012']);   // looping, and the colour profile
function gif(buf, keep) {
  const colours = (flags) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  // A run of blocks, each starting with its length, up to an empty one
  const blocksEnd = (at) => { while (at < buf.length && buf[at]) at += buf[at] + 1; return Math.min(buf.length, at + 1); };
  let at = 13 + colours(buf[10]);
  keep(0, Math.min(buf.length, at));
  while (at < buf.length) {
    if (buf[at] === 0x2c && at + 10 < buf.length) {   // a picture
      const end = blocksEnd(at + 10 + colours(buf[at + 9]) + 1);
      keep(at, end);
      at = end;
    } else if (buf[at] === 0x21) {   // an extension: timing and transparency, or an application's (others are left out)
      const end = blocksEnd(at + 2);
      if (buf[at + 1] === 0xf9 || (buf[at + 1] === 0xff && GIF_APPS.has(buf.toString('latin1', at + 3, at + 14)))) keep(at, end);
      at = end;
    } else {
      if (buf[at] === 0x3b) keep(at, at + 1);   // the end
      break;
    }
  }
  return false;
}

// HEIC/AVIF: the file is a row of boxes, and the picture is in these. Another box (a motion photo's "mpvd" video, a
// "uuid") is emptied where it is, because the picture is found by its position in the file, or cut off at the end.
const HEIF_BOXES = new Set(['ftyp', 'meta', 'mdat', 'free', 'skip']);
// Sequences are saved again as one still picture (imageService.js), and a Canon RAW isn't kept
const OTHER_BRANDS = new Set(['avis', 'msf1', 'hevc', 'hevx', 'crx ']);
function heif(buf, keep) {
  let end = 0;
  for (let at = 0; at + 8 <= buf.length;) {
    const type = buf.toString('latin1', at + 4, at + 8);
    let size = buf.readUInt32BE(at), head = 8;
    if (size === 1 && at + 16 <= buf.length) { size = Number(buf.readBigUInt64BE(at + 8)); head = 16; }
    if (size === 0) size = buf.length - at;   // up to the end of the file
    const known = HEIF_BOXES.has(type);
    if (size < head || (!known && at + size > buf.length)) break;
    const next = Math.min(buf.length, at + size);
    if (known) end = next;
    else { buf.write('free', at + 4, 'latin1'); buf.fill(0, at + head, next); }
    at = next;
  }
  keep(0, end);
  return scan(buf.subarray(0, end));
}

// HEIC/AVIF and camera RAW files: EXIF blocks are found by their "Exif\0\0" + TIFF header, and XMP
// by its <x:xmpmeta> wrapper. Only blocks that parse as real EXIF are touched.
function scan(buf) {
  let removed = false;
  // Camera RAW files built on TIFF (CR2, NEF, ARW, DNG, ORF, RW2, PEF...): the GPS sits in the file's own first directory
  if ((buf[0] === 0x49 && buf[1] === 0x49) || (buf[0] === 0x4d && buf[1] === 0x4d)) removed = emptyGps(buf, 0, buf.length, { loose: true }) || removed;
  // Canon CR3: GPS is the CMT4 box (a TIFF block whose first directory is the GPS one)
  const cmt4 = buf.indexOf('CMT4', 0, 'latin1');
  if (cmt4 > 0 && cmt4 < 1048576) removed = emptyGps(buf, cmt4 + 4, buf.length, { loose: true, gpsAtRoot: true }) || removed;
  for (let i = buf.indexOf(EXIF_HEADER); i !== -1; i = buf.indexOf(EXIF_HEADER, i + 6)) {
    if (isTiffAt(buf, i + 6)) removed = emptyGps(buf, i + 6, buf.length) || removed;
  }
  for (let i = buf.indexOf('<x:xmpmeta', 0, 'latin1'); i !== -1; i = buf.indexOf('<x:xmpmeta', i + 10, 'latin1')) {
    const close = buf.indexOf('</x:xmpmeta>', i, 'latin1');
    if (close === -1) break;
    removed = blankXmpGps(buf, i, close) || removed;
  }
  return removed;
}

/**
 * A copy of the photo with its location and hidden data removed. { buffer, removed } (removed: there was location).
 */
export function stripLocation(input, { inPlace = false } = {}) {
  // inPlace: change the given buffer (an upload that's ours anyway) instead of a copy, so a big RAW file isn't held twice
  const buf = inPlace && Buffer.isBuffer(input) ? input : Buffer.from(input);
  // The parts to keep are moved together at the end, in the same memory
  const parts = [];
  const keep = (start, end) => {
    const last = parts.at(-1);
    if (last && last[1] === start) last[1] = end; else parts.push([start, end]);
  };
  let walk = null;
  if (buf[0] === 0xff && buf[1] === 0xd8) walk = jpeg;
  else if (buf.length > 8 && startsWith(buf, 1, 'PNG')) walk = png;
  else if (buf.length > 12 && startsWith(buf, 0, 'RIFF') && startsWith(buf, 8, 'WEBP')) walk = webp;
  else if (buf.length > 13 && startsWith(buf, 0, 'GIF8')) walk = gif;
  else if (buf.length > 12 && startsWith(buf, 4, 'ftyp') && !OTHER_BRANDS.has(buf.toString('latin1', 8, 12))) walk = heif;
  if (!walk) return { buffer: buf, removed: scan(buf) };
  const removed = walk(buf, keep);
  let size = 0;
  for (const [start, end] of parts) { if (start !== size) buf.copyWithin(size, start, end); size += end - start; }
  return { buffer: buf.subarray(0, size), removed };
}

// For tests and checks: does this file still say where it was taken?
export function hasLocation(input) {
  const copy = Buffer.from(input);
  return stripLocation(copy).removed;
}
