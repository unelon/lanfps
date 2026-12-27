// npm run host: serves the finished game to everyone on the WiFi, and holds their matches.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname, sep } from 'node:path';
import { attach, addresses } from './hub.js';
const ROOT = fileURLToPath(new URL('../dist/', import.meta.url)),
  PORT = +process.env.PORT || 5210,
  TYPE = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.glb': 'model/gltf-binary',
    '.hdr': 'application/octet-stream',
    '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
  };
const http = createServer((req, res) => {
  const no = (n) => {
    res.writeHead(n);
    res.end();
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return no(405);
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  } catch {
    return no(400);
  }
  if (path.endsWith(sep)) path += 'index.html';
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || path.includes('\0')) return no(403);
  let st;
  try {
    st = statSync(file);
  } catch {
    return no(404);
  }
  if (!st.isFile()) return no(404);
  const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`,
    head = {
      'Content-Type': TYPE[extname(file)] || 'application/octet-stream',
      'Cache-Control': path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ETag: tag,
      'X-Content-Type-Options': 'nosniff',
    };
  const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  head['Accept-Ranges'] = 'bytes'; // films are asked for in pieces
  if (part) {
    const a = +part[1],
      b = Math.min(st.size - 1, part[2] ? +part[2] : Infinity);
    if (a > b) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    res.writeHead(206, { ...head, 'Content-Length': b - a + 1, 'Content-Range': `bytes ${a}-${b}/${st.size}` });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file, { start: a, end: b })
      .on('error', () => res.destroy())
      .pipe(res);
    return;
  }
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304, head);
    return res.end();
  }
  res.writeHead(200, { ...head, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
});
attach(http, PORT);
http.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the game running in another window?` : e.message);
  process.exit(1);
});
http.listen(PORT, '0.0.0.0', () =>
  console.log(
    `\n  LAN FPS is open\n\n  On this machine:   http://localhost:${PORT}\n${addresses(PORT)
      .map((a) => `  Others on WiFi:    ${a}\n`)
      .join('')}\n  Ctrl+C closes it.\n`,
  ),
);
