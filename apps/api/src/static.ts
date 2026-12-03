import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8',
};

export const hasWebBuild = (dir: string) => existsSync(join(dir, 'index.html'));

const isApi = (pathname: string) => pathname === '/health' || pathname === '/ws' || pathname.startsWith('/api/');

/** Serves the built web app for GET and HEAD outside the API routes; client routes fall back to index.html. */
export function createStaticHandler(dir: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isApi(pathname)) return false;
    const notFound = () => {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return true;
    };
    let file: string;
    try {
      file = normalize(join(dir, decodeURIComponent(pathname)));
    } catch {
      return notFound();
    }
    if (file !== dir && !file.startsWith(dir + sep)) return notFound();
    const asset = extname(file) !== '' && existsSync(file) && statSync(file).isFile();
    if (!asset && extname(pathname) !== '') return notFound();
    const target = asset ? file : join(dir, 'index.html');
    const headers: Record<string, string> = {
      'content-type': TYPES[extname(target)] ?? 'application/octet-stream',
      'cache-control': asset && pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    };
    if (pathname.startsWith('/invite/')) headers['referrer-policy'] = 'no-referrer';
    const body = await readFile(target);
    res.writeHead(200, { ...headers, 'content-length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}
