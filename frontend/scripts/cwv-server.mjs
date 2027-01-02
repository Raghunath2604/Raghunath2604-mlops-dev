import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.sha256': 'text/plain; charset=utf-8',
  '.bsdiff4': 'application/octet-stream',
  '.bsdiff': 'application/octet-stream',
  '.delta': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/vnd.microsoft.icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.webmanifest']);
const COMPRESS_CACHE = new Map();

const server = http.createServer((req, res) => {
  let urlPath = (req.url || '/').split('?')[0];
  // Stub read-only boot endpoints strictly for offline Lighthouse CI (prevents 404 console noise).
  if (urlPath === '/v1/auth/session') {
    const body = JSON.stringify({ authenticated: false, user: null });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
    return;
  }
  if (urlPath === '/v1/public/preview') {
    const body = JSON.stringify({ ok: true, mode: 'static_cwv' });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
    return;
  }
  if (urlPath === '/') urlPath = '/index.html';
  let filePath = path.join(rootDir, urlPath.replace(/^\/+/, ''));
  if (!fs.existsSync(filePath) && !path.extname(filePath) && fs.existsSync(filePath + '.html')) {
    filePath = filePath + '.html';
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const ct = MIME[ext] || 'application/octet-stream';
  const cc = urlPath.startsWith('/assets/') || urlPath.startsWith('/fonts/') || /\.(webp|avif|png|jpg|jpeg|svg|woff2|mp4|ico)$/.test(urlPath)
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=0, must-revalidate';

  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (COMPRESS.has(ext) && /\bbr\b/i.test(acceptEnc) && typeof zlib.brotliCompressSync === 'function') {
    const cacheKey = `br:${filePath}:${stat.mtimeMs}`;
    let br = COMPRESS_CACHE.get(cacheKey);
    if (!br) {
      const raw = fs.readFileSync(filePath);
      br = zlib.brotliCompressSync(raw, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
      });
      COMPRESS_CACHE.set(cacheKey, br);
    }
    res.writeHead(200, {
      'Content-Type': ct,
      'Content-Encoding': 'br',
      'Content-Length': br.length,
      'Cache-Control': cc,
      'Vary': 'Accept-Encoding',
    });
    res.end(br);
    return;
  }
  if (COMPRESS.has(ext) && /\bgzip\b/i.test(acceptEnc)) {
    const cacheKey = `gz:${filePath}:${stat.mtimeMs}`;
    let gz = COMPRESS_CACHE.get(cacheKey);
    if (!gz) {
      gz = zlib.gzipSync(fs.readFileSync(filePath));
      COMPRESS_CACHE.set(cacheKey, gz);
    }
    res.writeHead(200, {
      'Content-Type': ct,
      'Content-Encoding': 'gzip',
      'Content-Length': gz.length,
      'Cache-Control': cc,
      'Vary': 'Accept-Encoding',
    });
    res.end(gz);
    return;
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': ct,
      'Cache-Control': cc,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Type': ct,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cc,
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[cwv-server] Serving ${rootDir} on http://127.0.0.1:${port}`);
});
