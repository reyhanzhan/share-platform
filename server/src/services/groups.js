import { db, nowISO, plain, plainAll } from '../db.js';

/**
 * Daftar Grup Facebook milik pengguna.
 *
 * Facebook tidak menyediakan cara memposting ke grup lewat link berbagi
 * (dialog sharer.php hanya memposting ke beranda sendiri, dan dialog kaya
 * yang punya opsi Grup mensyaratkan app_id). Jadi caranya: simpan link
 * grupnya, lalu buka satu per satu dengan caption sudah tersalin —
 * pengguna tinggal tempel dan tekan Posting.
 */

export const DEFAULT_CATEGORY = 'Umum';

/**
 * Terima berbagai bentuk masukan lalu rapikan jadi URL grup yang benar:
 *   123456789                                  -> https://www.facebook.com/groups/123456789
 *   facebook.com/groups/jualanjakarta           -> https://www.facebook.com/groups/jualanjakarta
 *   https://m.facebook.com/groups/123/?ref=xyz  -> https://www.facebook.com/groups/123
 */
export function normalizeGroupUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ok: false, error: 'Link atau ID grup wajib diisi' };

  // Hanya angka/slug polos -> anggap ID grup
  if (/^[A-Za-z0-9._-]+$/.test(raw) && !raw.includes('.com')) {
    return { ok: true, url: `https://www.facebook.com/groups/${raw}` };
  }

  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return { ok: false, error: 'Format link grup tidak valid' };
  }

  if (!/(^|\.)facebook\.com$|(^|\.)fb\.com$/i.test(parsed.hostname)) {
    return { ok: false, error: 'Link harus berasal dari facebook.com' };
  }

  const match = parsed.pathname.match(/\/groups\/([^/?#]+)/i);
  if (!match) {
    return { ok: false, error: 'Link grup harus memuat /groups/… — contoh: facebook.com/groups/namagrup' };
  }
  return { ok: true, url: `https://www.facebook.com/groups/${match[1]}` };
}

function validate({ name, category, url }) {
  const errors = [];
  if (!String(name || '').trim()) errors.push('Nama grup wajib diisi');
  if (String(name || '').length > 120) errors.push('Nama grup maksimal 120 karakter');
  if (String(category || '').length > 60) errors.push('Kategori maksimal 60 karakter');
  const norm = normalizeGroupUrl(url);
  if (!norm.ok) errors.push(norm.error);
  return { errors, url: norm.url };
}

export function listGroups({ category } = {}) {
  const rows = category
    ? db.prepare('SELECT * FROM fb_groups WHERE category = ? ORDER BY category, name').all(category)
    : db.prepare('SELECT * FROM fb_groups ORDER BY category, name').all();
  return plainAll(rows);
}

export function getGroup(id) {
  return plain(db.prepare('SELECT * FROM fb_groups WHERE id = ?').get(id));
}

export function listCategories() {
  const rows = plainAll(
    db.prepare('SELECT category, COUNT(*) AS count FROM fb_groups GROUP BY category ORDER BY category').all()
  );
  return rows;
}

export function createGroup({ name, category, url }) {
  const cat = String(category || '').trim() || DEFAULT_CATEGORY;
  const { errors, url: clean } = validate({ name, category: cat, url });
  if (errors.length) return { ok: false, error: errors.join(', ') };

  const existing = plain(db.prepare('SELECT * FROM fb_groups WHERE url = ?').get(clean));
  if (existing) return { ok: false, error: `Grup ini sudah ada dalam daftar dengan nama "${existing.name}"`, duplicate: existing };

  const ts = nowISO();
  const info = db
    .prepare('INSERT INTO fb_groups (name, category, url, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(String(name).trim(), cat, clean, ts, ts);
  return { ok: true, group: getGroup(Number(info.lastInsertRowid)) };
}

export function updateGroup(id, { name, category, url }) {
  const cur = getGroup(id);
  if (!cur) return { ok: false, error: 'Grup tidak ditemukan' };

  const next = {
    name: name ?? cur.name,
    category: (category ?? cur.category).trim() || DEFAULT_CATEGORY,
    url: url ?? cur.url,
  };
  const { errors, url: clean } = validate(next);
  if (errors.length) return { ok: false, error: errors.join(', ') };

  const clash = plain(db.prepare('SELECT * FROM fb_groups WHERE url = ? AND id != ?').get(clean, id));
  if (clash) return { ok: false, error: `Link ini sudah dipakai grup "${clash.name}"` };

  db.prepare('UPDATE fb_groups SET name = ?, category = ?, url = ?, updated_at = ? WHERE id = ?').run(
    String(next.name).trim(),
    next.category,
    clean,
    nowISO(),
    id
  );
  return { ok: true, group: getGroup(id) };
}

export function deleteGroup(id) {
  if (!getGroup(id)) return false;
  db.prepare('DELETE FROM fb_groups WHERE id = ?').run(id);
  return true;
}

export function clearGroups() {
  db.prepare('DELETE FROM fb_groups').run();
}

/** Impor banyak grup sekaligus; yang sudah ada dilewati, bukan digandakan. */
export function importGroups(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'Data impor harus berupa daftar' };
  let added = 0;
  let skipped = 0;
  const failed = [];
  for (const item of list.slice(0, 500)) {
    const res = createGroup({ name: item?.name, category: item?.category, url: item?.url });
    if (res.ok) added += 1;
    else if (res.duplicate) skipped += 1;
    else failed.push(`${item?.name || '(tanpa nama)'}: ${res.error}`);
  }
  return { ok: true, added, skipped, failed };
}
