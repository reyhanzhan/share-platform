import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { executeStore } from '../server/store.js';
let pool;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metode tidak didukung.' });
  }
  if (!(req.headers['content-type'] || '').startsWith('application/json')) {
    return res.status(415).json({ error: 'Gunakan JSON.' });
  }
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: 'Database Neon belum dikonfigurasi pada server.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (JSON.stringify(body)?.length > 100000) return res.status(413).json({ error: 'Permintaan terlalu besar.' });
    if (!pool) {
      pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000, statement_timeout: 15000 });
      pool.on('error', () => {});
      attachDatabasePool(pool);
    }
    return res.status(200).json({ data: await executeStore(pool, body) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'DUPLIKAT' });
    if (err instanceof SyntaxError || err.status === 400 || /^22|^23/.test(err.code || '')) return res.status(400).json({ error: 'Permintaan data tidak valid.' });
    if (err.code === '42P01') return res.status(503).json({ error: 'Tabel database belum disiapkan.' });
    return res.status(503).json({ error: 'Server database belum dapat diakses. Coba lagi beberapa saat.' });
  }
}
