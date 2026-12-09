// Serves the static export (out/) the way GitHub Pages does, so it can be tested before uploading:
//   npm run preview          -> http://localhost:3002     (PORT=xxxx to change)
// GitHub Pages rules copied here: /name serves name.html; a folder serves its index.html (and /folder redirects to
// /folder/); anything else gets 404.html with a 404 status.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..', 'out');
const port = Number(process.env.PORT) || 3002;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json',
};
if (!fs.existsSync(root)) { console.error('No out/ folder. Run `npm run build` first.'); process.exit(1); }

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const isDir = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
// Cached like GitHub Pages does (cache-control: max-age=600 and last-modified on every file), so page-to-page timings
// here match the live site's: a page that's opened next reuses the scripts, styles and fonts it already has
// Text files go out gzipped, as GitHub Pages sends them: without that the page looks several times heavier here than live
const squeezes = new Set(['.html', '.css', '.js', '.mjs', '.json', '.txt', '.svg', '.webmanifest']);
const send = (res, status, file, req) => {
  const ext = path.extname(file).toLowerCase(), zip = squeezes.has(ext) && /gzip/.test(req?.headers['accept-encoding'] || '');
  res.writeHead(status, {
    'Content-Type': types[ext] || 'application/octet-stream',
    'Cache-Control': 'max-age=600',
    'Last-Modified': fs.statSync(file).mtime.toUTCString(),
    ...(squeezes.has(ext) ? { Vary: 'Accept-Encoding' } : null),
    ...(zip ? { 'Content-Encoding': 'gzip' } : null),
  });
  const out = fs.createReadStream(file);
  if (zip) out.pipe(zlib.createGzip({ level: 6 })).pipe(res); else out.pipe(res);
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  const file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (p.endsWith('/') && isFile(path.join(file, 'index.html'))) return send(res, 200, path.join(file, 'index.html'), req);
  if (!p.endsWith('/') && isFile(file)) return send(res, 200, file, req);
  if (!p.endsWith('/') && isDir(file) && isFile(path.join(file, 'index.html'))) {
    res.writeHead(301, { Location: p + '/' + url.search }).end(); return;
  }
  if (!p.endsWith('/') && isFile(file + '.html')) return send(res, 200, file + '.html', req);
  const notFound = path.join(root, '404.html');
  if (isFile(notFound)) return send(res, 404, notFound, req);
  res.writeHead(404).end('Not found');
}).listen(port, () => console.log(`Static export (as GitHub Pages serves it): http://localhost:${port}`));
