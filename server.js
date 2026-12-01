/* Zero-dependency local server with the same routing as production (vercel.json).
   Run: node server.js            Optional: PORT=3000 node server.js */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4173;
const AUTH_ROUTES = new Set(['/login', '/signup', '/forgot-password', '/terms', '/privacy']);
const isApp = p => p === '/onboarding' || p === '/app' || p.startsWith('/app/');
const PUBLIC_DIRS = ['/css/', '/js/', '/assets/'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml'
};

/* Only listed pages and public folders are served; everything else is a 404. */
function resolve(pathname) {
  if (pathname === '/' || pathname === '/index.html') return 'index.html';
  if (pathname === '/auth.html' || AUTH_ROUTES.has(pathname.replace(/\/+$/, ''))) return 'auth.html';
  if (pathname === '/app.html' || isApp(pathname.replace(/\/+$/, ''))) return 'app.html';
  if (!PUBLIC_DIRS.some(dir => pathname.startsWith(dir))) return null;
  const file = path.normalize(path.join(ROOT, pathname));
  const inside = PUBLIC_DIRS.some(dir => file.startsWith(path.join(ROOT, dir)));
  return inside && Object.hasOwn(TYPES, path.extname(file)) ? path.relative(ROOT, file) : null;
}

function send(res, status, file, head) {
  fs.readFile(path.join(ROOT, file), (error, body) => {
    if (error) {
      if (file !== '404.html') return send(res, 404, '404.html', head);
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(status, {
      'Content-Type': TYPES[path.extname(file)],
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(head ? undefined : body);
  });
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { pathname = null; }
  const file = pathname && !pathname.includes('\0') ? resolve(pathname) : null;
  send(res, file ? 200 : 404, file || '404.html', req.method === 'HEAD');
}).listen(PORT, '127.0.0.1', () => console.log(`LeadSpark running at http://localhost:${PORT}`));
