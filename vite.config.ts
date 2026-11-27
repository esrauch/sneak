import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(ROOT_DIR, 'data');

const BUILD_DATA_FILES = ['schemas/tiles.json', 'generated/the-brambles.map.json'] as const;

type NextFn = (err?: unknown) => void;
type MiddlewareStack = {
  use: (fn: (req: IncomingMessage, res: ServerResponse, next: NextFn) => void) => void;
};

function attachDataMiddleware(middlewares: MiddlewareStack): void {
  middlewares.use((req, res, next) => {
    const rawUrl = req.url ?? '';
    const pathname = rawUrl.split('?')[0] ?? '';
    if (!pathname.startsWith('/data/')) {
      next();
      return;
    }

    const relPath = decodeURIComponent(pathname.slice('/data/'.length));
    const resolved = path.resolve(DATA_DIR, relPath);
    if (!resolved.startsWith(DATA_DIR + path.sep)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      next();
      return;
    }

    if (resolved.endsWith('.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    } else {
      res.setHeader('Content-Type', 'application/octet-stream');
    }
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    fs.createReadStream(resolved).pipe(res);
  });
}

function bramblesDataPlugin(): Plugin {
  return {
    name: 'sneak-brambles-data',
    configureServer(server) {
      attachDataMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachDataMiddleware(server.middlewares);
    },
    writeBundle(options) {
      const outDir = options.dir
        ? path.resolve(ROOT_DIR, options.dir)
        : path.resolve(ROOT_DIR, 'dist');
      for (let i = 0; i < BUILD_DATA_FILES.length; i++) {
        const rel = BUILD_DATA_FILES[i];
        const src = path.join(DATA_DIR, rel);
        const dst = path.join(outDir, 'data', rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }
    },
  };
}

export default defineConfig({
  plugins: [bramblesDataPlugin()],
  server: {
    host: true,
    port: 5179,
    strictPort: true,
    headers: {
      'Cache-Control': 'no-store, must-revalidate',
    },
  },
  preview: {
    host: true,
    port: 5179,
    strictPort: true,
    headers: {
      'Cache-Control': 'no-store, must-revalidate',
    },
  },
});
