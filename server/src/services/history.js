import { db, nowISO, plain, plainAll } from '../db.js';

/**
 * Catatan apa saja yang pernah dibagikan.
 * Link tetap ditempel manual oleh pengguna tiap kali; riwayat ini
 * hanya catatan, plus memudahkan kalau ingin membagikan ulang.
 */

function parsePlatforms(v) {
  if (Array.isArray(v)) return v;
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function listShares({ limit = 100 } = {}) {
  const rows = plainAll(
    db.prepare('SELECT * FROM shares ORDER BY id DESC LIMIT ?').all(Math.min(500, Number(limit) || 100))
  );
  return rows.map((r) => ({ ...r, platforms: parsePlatforms(r.platforms) }));
}

export function getShare(id) {
  const row = plain(db.prepare('SELECT * FROM shares WHERE id = ?').get(id));
  return row ? { ...row, platforms: parsePlatforms(row.platforms) } : null;
}

export function recordShare({ title, description, link, caption, platforms }) {
  const list = Array.isArray(platforms) ? platforms.filter((p) => typeof p === 'string') : [];
  const info = db
    .prepare(
      'INSERT INTO shares (title, description, link, caption, platforms, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      String(title || '').slice(0, 300),
      String(description || '').slice(0, 2000),
      String(link || ''),
      String(caption || '').slice(0, 4000),
      JSON.stringify(list),
      nowISO()
    );
  return getShare(Number(info.lastInsertRowid));
}

/** Tambahkan platform ke catatan yang sudah ada (saat pengguna membagikan satu per satu). */
export function appendPlatform(id, platform) {
  const cur = getShare(id);
  if (!cur) return null;
  if (!cur.platforms.includes(platform)) {
    const next = [...cur.platforms, platform];
    db.prepare('UPDATE shares SET platforms = ? WHERE id = ?').run(JSON.stringify(next), id);
  }
  return getShare(id);
}

export function deleteShare(id) {
  if (!db.prepare('SELECT 1 AS x FROM shares WHERE id = ?').get(id)) return false;
  db.prepare('DELETE FROM shares WHERE id = ?').run(id);
  return true;
}

export function clearShares() {
  db.prepare('DELETE FROM shares').run();
}

export function shareStats() {
  const total = db.prepare('SELECT COUNT(*) AS n FROM shares').get().n;
  const rows = plainAll(db.prepare('SELECT platforms FROM shares').all());
  const perPlatform = {};
  for (const r of rows) {
    for (const p of parsePlatforms(r.platforms)) perPlatform[p] = (perPlatform[p] || 0) + 1;
  }
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = db.prepare("SELECT COUNT(*) AS n FROM shares WHERE substr(created_at, 1, 10) = ?").get(today).n;
  return { total, today: todayCount, perPlatform };
}
