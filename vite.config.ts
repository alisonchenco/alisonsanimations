import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';

function localPortfolio(): Plugin {
  const root = path.resolve('.local/portfolio');
  const types: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mov': 'video/quicktime' };
  const middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    let pathname: string;
    try { pathname = new URL(request.url ?? '/', 'http://localhost').pathname; }
    catch { response.statusCode = 400; response.end('Invalid request path.'); return; }
    if (!pathname.startsWith('/local-portfolio/')) { next(); return; }
    let relative: string;
    try { relative = decodeURIComponent(pathname.slice('/local-portfolio/'.length)); }
    catch { response.statusCode = 400; response.end('Invalid local asset path.'); return; }
    const target = path.resolve(root, relative);
    if (!target.startsWith(root + path.sep) || relative.split('/').some(part => part === '..' || part === '.')) {
      response.statusCode = 403; response.end('Invalid local asset path.'); return;
    }
    void stat(target).then(file => {
      if (!file.isFile()) { response.statusCode = 404; response.end('Local asset not found.'); return; }
      response.setHeader('Content-Type', types[path.extname(target).toLowerCase()] ?? 'application/octet-stream');
      response.setHeader('Content-Length', file.size);
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      if (relative.startsWith('originals/')) response.setHeader('Content-Disposition', 'attachment');
      const stream = createReadStream(target);
      stream.on('error', error => {
        console.error('Could not read a local portfolio asset.', error);
        if (response.headersSent) response.destroy(error);
        else {
          response.removeHeader('Content-Length');
          response.setHeader('Content-Type', 'text/plain');
          response.statusCode = 500;
          response.end('Could not read local asset.');
        }
      });
      stream.pipe(response);
    }).catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        response.statusCode = 404; response.end('Local asset not imported.'); return;
      }
      console.error('Could not locate a local portfolio asset.', error);
      response.statusCode = 500; response.end('Could not locate local asset.');
    });
  };
  return {
    name: 'local-portfolio',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}

export default defineConfig({
  plugins: [react(), localPortfolio()],
  test: { include: ['src/**/*.test.ts'] },
});
