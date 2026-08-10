import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';

import { HTTP_PORT, WEB_DIST } from './config.js';
import { logger } from './logger.js';
import api from './routes/api.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', api);

// Sajikan hasil build frontend bila ada (produksi: satu port untuk semuanya)
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
} else {
  app.get('/', (req, res) => {
    res.type('html').send(
      `<h1>Share Hub API</h1><p>Backend berjalan. Frontend belum di-build.</p>
       <p>Jalankan <code>npm run dev</code> di root, lalu buka <a href="http://localhost:5173">http://localhost:5173</a>.</p>`
    );
  });
}

app.use((err, req, res, next) => {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  logger.error('http', `${req.method} ${req.originalUrl} — ${err.message}`);
  if (res.headersSent) return next(err);
  res.status(status).json({ ok: false, error: err.message || 'Terjadi kesalahan internal' });
});

const server = app.listen(HTTP_PORT, () => {
  logger.success('system', `Share Hub berjalan di http://localhost:${HTTP_PORT}`);
});

function shutdown(signal) {
  logger.warn('system', `Menerima ${signal}, mematikan layanan…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export { app, server };
