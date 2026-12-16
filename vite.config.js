import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// In development the encrypted media lives in ./media (a checkout of the `media` branch).
const serveMedia = () => ({
  name: 'serve-media',
  configureServer(server) { server.middlewares.use(mw(server.config.base)); },
  configurePreviewServer(server) { server.middlewares.use(mw(server.config.base)); },
});
const mw = (base) => (req, res, next) => {
  const url = (req.url || '').split('?')[0];
  const prefix = (base.startsWith('.') ? '' : base.replace(/\/$/, '')) + '/media/';
  if (!url.startsWith(prefix)) return next();
  const file = path.join(process.cwd(), 'media', path.basename(url));
  if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream');
  res.setHeader('Content-Length', fs.statSync(file).size);
  fs.createReadStream(file).pipe(res);
};

export default defineConfig({
  base: process.env.VAULT_BASE || './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().replace(/\D/g, '').slice(0, 14)) },
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  plugins: [serveMedia()],
  server: { host: true },
});
