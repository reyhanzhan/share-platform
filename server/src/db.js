import { DatabaseSync } from 'node:sqlite';
import { DB_FILE } from './config.js';

export const db = new DatabaseSync(DB_FILE);

db.exec('PRAGMA journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  platform   TEXT NOT NULL,
  name       TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shares (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  link        TEXT NOT NULL,
  caption     TEXT NOT NULL DEFAULT '',
  platforms   TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fb_groups (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'Umum',
  url        TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shares_created ON shares(id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_url ON fb_groups(url);
`);

export const nowISO = () => new Date().toISOString();

/** node:sqlite mengembalikan objek null-prototype; ubah jadi objek biasa. */
export const plain = (row) => (row ? { ...row } : row);
export const plainAll = (rows) => (rows || []).map((r) => ({ ...r }));

/* -------------------------------- settings -------------------------------- */

export const DEFAULT_SETTINGS = {
  brand_name: 'Share Hub',
  default_platforms: 'whatsapp,facebook,instagram,tiktok',
  copy_on_share: '1',
  share_mode: 'queue',
  include_fb_groups: '1',
  theme: 'dark',
};

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key] ?? '';
}

export function getAllSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of plainAll(db.prepare('SELECT key, value FROM settings').all())) out[r.key] = r.value;
  return out;
}

export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, String(value ?? ''));
}

/* --------------------------------- seed ---------------------------------- */

const SEED_TEMPLATES = [
  {
    platform: 'all',
    name: 'Pengumuman Umum',
    body: '🔴 LIVE SEKARANG!\n\n{{title}}\n\n{{description}}\n\nTonton di sini 👉 {{link}}',
    is_default: 1,
  },
  {
    platform: 'whatsapp',
    name: 'WhatsApp — Singkat',
    body: '🔴 *LIVE SEKARANG*\n\n*{{title}}*\n\n{{description}}\n\nGabung sekarang 👉 {{link}}',
    is_default: 1,
  },
  {
    platform: 'facebook',
    name: 'Facebook — Post',
    body: '🔴 LIVE SEKARANG: {{title}}\n\n{{description}}\n\nTonton: {{link}}',
    is_default: 1,
  },
  {
    platform: 'instagram',
    name: 'Instagram — Caption',
    body: '🔴 Kita LIVE! {{title}}\n\n{{description}}\n\nLink ada di bio 👆\n{{link}}\n\n#live #streaming',
    is_default: 1,
  },
  {
    platform: 'tiktok',
    name: 'TikTok — Caption',
    body: '🔴 LIVE! {{title}}\n\n{{link}}\n\n#live #fyp #foryou',
    is_default: 1,
  },
];

export function seed() {
  const ts = nowISO();
  if (db.prepare('SELECT COUNT(*) AS n FROM templates').get().n === 0) {
    const ins = db.prepare(
      'INSERT INTO templates (platform, name, body, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const t of SEED_TEMPLATES) ins.run(t.platform, t.name, t.body, t.is_default, ts, ts);
  }
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (!db.prepare('SELECT 1 AS x FROM settings WHERE key = ?').get(k)) setSetting(k, v);
  }
}

seed();
