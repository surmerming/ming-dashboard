import { createReadStream, statSync } from 'node:fs';
import { extname } from 'node:path';

export const name = 'ming-dashboard';
export const inject = ['webServer'];
const root = new URL('../web-dist/', import.meta.url);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function handler(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const relative = url.pathname.replace(/^\/dsh-ming-dashboard(\/app)?\/?/, '') || 'index.html';
  const file = new URL(relative, root);
  try {
    const path = file.pathname;
    statSync(path);
    res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' });
    createReadStream(path).pipe(res);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/dsh-ming-dashboard', handler }), 'ming-dashboard: web');
}
