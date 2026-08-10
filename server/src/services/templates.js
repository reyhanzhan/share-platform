import { db, nowISO, plain, plainAll } from '../db.js';
import { logger } from '../logger.js';

export const TEMPLATE_PLATFORMS = ['all', 'whatsapp', 'facebook', 'instagram', 'tiktok'];

const FALLBACK = {
  id: 0,
  platform: 'all',
  name: 'Bawaan',
  body: '🔴 LIVE SEKARANG!\n\n{{title}}\n\n{{description}}\n\nTonton di sini 👉 {{link}}',
  is_default: 1,
};

export const TEMPLATE_VARIABLES = [
  { key: 'title', label: 'Judul siaran' },
  { key: 'description', label: 'Deskripsi siaran' },
  { key: 'link', label: 'Link tonton' },
  { key: 'brand', label: 'Nama brand (dari Pengaturan)' },
  { key: 'date', label: 'Tanggal hari ini' },
  { key: 'time', label: 'Jam sekarang' },
];

export function listTemplates({ platform } = {}) {
  const rows = platform
    ? db.prepare('SELECT * FROM templates WHERE platform = ? ORDER BY is_default DESC, id').all(platform)
    : db.prepare('SELECT * FROM templates ORDER BY platform, is_default DESC, id').all();
  return plainAll(rows).map((r) => ({ ...r, is_default: !!r.is_default }));
}

export function getTemplate(id) {
  const row = plain(db.prepare('SELECT * FROM templates WHERE id = ?').get(id));
  return row ? { ...row, is_default: !!row.is_default } : null;
}

/** Template default untuk sebuah platform, jatuh ke 'all', lalu ke bawaan. */
export function getDefaultTemplate(platform) {
  const specific = plain(
    db.prepare('SELECT * FROM templates WHERE platform = ? AND is_default = 1 ORDER BY id LIMIT 1').get(platform)
  );
  if (specific) return specific;
  const any = plain(db.prepare('SELECT * FROM templates WHERE platform = ? ORDER BY id LIMIT 1').get(platform));
  if (any) return any;
  const general = plain(db.prepare("SELECT * FROM templates WHERE platform = 'all' ORDER BY is_default DESC, id LIMIT 1").get());
  return general || FALLBACK;
}

export function createTemplate({ platform, name, body, is_default }) {
  const errors = validate({ platform, name, body });
  if (errors.length) return { ok: false, error: errors.join(', ') };
  const ts = nowISO();
  if (is_default) db.prepare('UPDATE templates SET is_default = 0 WHERE platform = ?').run(platform);
  const info = db
    .prepare('INSERT INTO templates (platform, name, body, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(platform, name.trim(), body, is_default ? 1 : 0, ts, ts);
  logger.info('template', `Template "${name}" dibuat untuk ${platform}`);
  return { ok: true, template: getTemplate(Number(info.lastInsertRowid)) };
}

export function updateTemplate(id, { platform, name, body, is_default }) {
  const cur = getTemplate(id);
  if (!cur) return { ok: false, error: 'Template tidak ditemukan' };
  const next = {
    platform: platform ?? cur.platform,
    name: name ?? cur.name,
    body: body ?? cur.body,
    is_default: is_default === undefined ? cur.is_default : !!is_default,
  };
  const errors = validate(next);
  if (errors.length) return { ok: false, error: errors.join(', ') };

  if (next.is_default) db.prepare('UPDATE templates SET is_default = 0 WHERE platform = ? AND id != ?').run(next.platform, id);
  db.prepare('UPDATE templates SET platform = ?, name = ?, body = ?, is_default = ?, updated_at = ? WHERE id = ?').run(
    next.platform,
    next.name.trim(),
    next.body,
    next.is_default ? 1 : 0,
    nowISO(),
    id
  );
  logger.info('template', `Template "${next.name}" diperbarui`);
  return { ok: true, template: getTemplate(id) };
}

export function deleteTemplate(id) {
  const cur = getTemplate(id);
  if (!cur) return { ok: false, error: 'Template tidak ditemukan' };
  const siblings = db.prepare('SELECT COUNT(*) AS n FROM templates WHERE platform = ?').get(cur.platform).n;
  if (cur.is_default && siblings <= 1 && cur.platform === 'all') {
    return { ok: false, error: 'Template umum terakhir tidak boleh dihapus — sistem butuh minimal satu template cadangan.' };
  }
  db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  if (cur.is_default) {
    const next = plain(db.prepare('SELECT id FROM templates WHERE platform = ? ORDER BY id LIMIT 1').get(cur.platform));
    if (next) db.prepare('UPDATE templates SET is_default = 1 WHERE id = ?').run(next.id);
  }
  logger.info('template', `Template "${cur.name}" dihapus`);
  return { ok: true };
}

function validate({ platform, name, body }) {
  const errors = [];
  if (!String(platform || '').trim()) errors.push('Platform wajib dipilih');
  else if (!TEMPLATE_PLATFORMS.includes(String(platform))) errors.push(`Platform "${platform}" tidak dikenal`);
  if (!String(name || '').trim()) errors.push('Nama template wajib diisi');
  if (!String(body || '').trim()) errors.push('Isi pesan wajib diisi');
  if (String(body || '').length > 4000) errors.push('Isi pesan maksimal 4000 karakter');
  return errors;
}
