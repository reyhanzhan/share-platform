/**
 * ============================================================
 *  LAPISAN PENYIMPANAN — bersama (Supabase) atau lokal (cadangan)
 * ============================================================
 *  Satu-satunya berkas yang tahu DI MANA data disimpan. Seluruh
 *  aturan main aplikasi tetap tinggal di api.js, jadi logikanya
 *  tidak digandakan untuk dua tempat penyimpanan yang berbeda.
 *
 *  BERSAMA (Supabase) — dipakai kalau VITE_SUPABASE_URL dan
 *  VITE_SUPABASE_ANON_KEY terisi. Data tersimpan di server, jadi
 *  grup/judul yang ditambahkan satu orang langsung terlihat oleh
 *  semua orang, di perangkat mana pun.
 *
 *  LOKAL (localStorage) — cadangan otomatis kalau kunci di atas
 *  belum diisi. Aplikasi tetap jalan, hanya saja datanya berhenti
 *  di perangkat itu saja. Berguna saat mengembangkan di komputer
 *  sendiri dan untuk pengujian.
 */
import { neonStore } from './neon-store.js';
import { createClient } from '@supabase/supabase-js';

const URL_ENV = String(import.meta.env?.VITE_SUPABASE_URL || '').trim();
const KEY_ENV = String(import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();

/** Salah tempel kunci adalah kesalahan paling sering — periksa sejak awal. */
function checkConfig(url, key) {
  if (!url && !key) return { ok: false, reason: 'kosong' };
  if (!url || !key) return { ok: false, reason: 'Alamat Supabase dan kunci anon harus diisi dua-duanya' };
  if (!/^https?:\/\/.+/i.test(url)) return { ok: false, reason: 'VITE_SUPABASE_URL harus berupa alamat lengkap (https://xxxx.supabase.co)' };
  if (/^service_role/i.test(key) || key.includes('service_role')) {
    return { ok: false, reason: 'Itu kunci service_role — jangan dipakai di browser. Pakai kunci anon/publishable.' };
  }
  return { ok: true, reason: '' };
}

const config = checkConfig(URL_ENV, KEY_ENV);
const useNeon = import.meta.env?.VITE_STORAGE_PROVIDER === 'neon';

export const REMOTE = {
  /** true kalau data disimpan bersama di Supabase. */
  enabled: useNeon || config.ok,
  provider: useNeon ? 'neon' : config.ok ? 'supabase' : 'localStorage',
  /** Kalau tidak aktif: kenapa. Kosong berarti memang belum disetel. */
  problem: useNeon || config.ok ? '' : config.reason === 'kosong' ? '' : config.reason,
};

const supabase = !useNeon && REMOTE.enabled
  ? createClient(URL_ENV, KEY_ENV, {
      auth: { persistSession: false },   // aplikasi ini tanpa login
      db: { schema: 'public' },
    })
  : null;

/* --------------------------- pesan galat ramah ---------------------------- */

/**
 * Pesan mentah Postgres tidak berarti apa-apa bagi pengguna awam.
 * Diterjemahkan ke kalimat yang menyebut apa yang harus dilakukan.
 */
function friendly(error, what) {
  const code = error?.code || '';
  const msg = String(error?.message || 'Kesalahan tidak dikenal');
  const status = Number(error?.status);

  if (code === '42P01' || /relation .* does not exist/i.test(msg)) {
    return new Error(
      `Tabel "${what}" belum ada di Supabase. Buka Supabase → SQL Editor, jalankan isi berkas supabase/schema.sql, lalu muat ulang halaman ini.`
    );
  }
  if (code === '42501' || /row-level security/i.test(msg)) {
    return new Error(
      `Supabase menolak akses ke "${what}". Jalankan ulang supabase/schema.sql — bagian policy di bawahnya yang membuka izin baca-tulis.`
    );
  }
  if (code === '23505') {
    return new Error('DUPLIKAT');   // ditangani di api.js jadi pesan yang sesuai konteks
  }
  if ([402, 429].includes(status) || /quota|rate limit|billing|payment required/i.test(msg)) {
    return new Error('Supabase membatasi permintaan karena batas pemakaian. Periksa status dan kuota proyek Supabase, atau alihkan penyimpanan ke Neon.');
  }
  if ([503, 521, 522].includes(status)) {
    return new Error('Layanan Supabase sedang tidak tersedia. Periksa status proyek dan kuotanya di dashboard Supabase.');
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) {
    return new Error('Layanan Supabase tidak merespons. Periksa koneksi internet serta status proyek dan kuota Supabase; masalahnya belum tentu dari koneksi internet Anda.');
  }
  if (/Invalid API key|JWT/i.test(msg)) {
    return new Error('Kunci Supabase ditolak. Periksa VITE_SUPABASE_ANON_KEY — salin ulang dari Supabase → Settings → API.');
  }
  return new Error(`${msg} (saat mengakses "${what}")`);
}

/* ============================ penyimpanan lokal ============================ */

const NS = 'sharehub';
const SEQ = `${NS}:seq`;

function lsRead(table, fallback = []) {
  try {
    const raw = localStorage.getItem(`${NS}:${table}`);
    if (raw === null) return fallback;
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

function lsWrite(table, rows) {
  try {
    localStorage.setItem(`${NS}:${table}`, JSON.stringify(rows));
  } catch (err) {
    throw new Error(
      `Gagal menyimpan ke penyimpanan browser (${err.name}). Coba kosongkan riwayat lama, atau matikan mode penyamaran.`
    );
  }
}

function lsNextId() {
  let n = 0;
  try {
    n = Number(localStorage.getItem(SEQ) || 0) + 1;
    localStorage.setItem(SEQ, String(n));
  } catch {
    n = Date.now();
  }
  return n;
}

const nowISO = () => new Date().toISOString();

/* Versi lama menyimpan settings sebagai objek {kunci: nilai}; sekarang berupa
   daftar baris {key, value}. Ubah bentuk lama sekali, lalu simpan ulang. */
function settingsRows() {
  const raw = lsRead('settings');
  if (Array.isArray(raw)) return raw;
  const rows = Object.entries(raw || {}).map(([key, value]) => ({ key, value: String(value) }));
  lsWrite('settings', rows);
  return rows;
}

const localStore = {
  async list(table) {
    return lsRead(table);
  },

  async insert(table, row) {
    const rows = lsRead(table);
    const created = { id: lsNextId(), created_at: nowISO(), updated_at: nowISO(), ...row };
    lsWrite(table, [...rows, created]);
    return created;
  },

  async update(table, id, patch) {
    const rows = lsRead(table);
    const found = rows.find((r) => Number(r.id) === Number(id));
    if (!found) return null;
    Object.assign(found, patch, { updated_at: nowISO() });
    lsWrite(table, rows);
    return found;
  },

  /** Perubahan massal — dipakai saat menurunkan tanda "default" dari template lain. */
  async updateWhere(table, match, patch) {
    const rows = lsRead(table);
    for (const r of rows) {
      if (Object.entries(match).every(([k, v]) => r[k] === v)) Object.assign(r, patch, { updated_at: nowISO() });
    }
    lsWrite(table, rows);
  },

  async remove(table, id) {
    const rows = lsRead(table);
    const next = rows.filter((r) => Number(r.id) !== Number(id));
    lsWrite(table, next);
    return next.length !== rows.length;
  },

  async clear(table) {
    lsWrite(table, []);
  },

  async settings() {
    const rows = settingsRows();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },

  async saveSettings(patch) {
    const rows = settingsRows();
    for (const [key, value] of Object.entries(patch)) {
      const found = rows.find((r) => r.key === key);
      if (found) found.value = String(value);
      else rows.push({ key, value: String(value) });
    }
    lsWrite('settings', rows);
  },

  /** Tidak ada "orang lain" di penyimpanan lokal, jadi tidak ada yang perlu dipantau. */
  watch() {
    return () => {};
  },
};

/* ========================== penyimpanan bersama ============================ */

const remoteStore = {
  async list(table, { order = 'id', ascending = true, limit } = {}) {
    let q = supabase.from(table).select('*').order(order, { ascending });
    if (limit) q = q.limit(limit);
    const { data, error } = await q;
    if (error) throw friendly(error, table);
    return data || [];
  },

  async insert(table, row) {
    const { data, error } = await supabase.from(table).insert(row).select().single();
    if (error) throw friendly(error, table);
    return data;
  },

  async update(table, id, patch) {
    const { data, error } = await supabase
      .from(table)
      .update({ ...patch, updated_at: nowISO() })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw friendly(error, table);
    return data;
  },

  async updateWhere(table, match, patch) {
    const { error } = await supabase.from(table).update({ ...patch, updated_at: nowISO() }).match(match);
    if (error) throw friendly(error, table);
  },

  async remove(table, id) {
    const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
    if (error) throw friendly(error, table);
    return (data || []).length > 0;
  },

  async clear(table) {
    // Postgres menolak DELETE tanpa syarat; "id lebih besar dari 0" mencakup semuanya.
    const { error } = await supabase.from(table).delete().gt('id', 0);
    if (error) throw friendly(error, table);
  },

  async settings() {
    const { data, error } = await supabase.from('settings').select('key, value');
    if (error) throw friendly(error, 'settings');
    return Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  },

  async saveSettings(patch) {
    const rows = Object.entries(patch).map(([key, value]) => ({ key, value: String(value), updated_at: nowISO() }));
    if (!rows.length) return;
    const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'key' });
    if (error) throw friendly(error, 'settings');
  },

  /**
   * Pantau perubahan dari orang lain. Dipakai halaman-halaman supaya
   * daftar di layar ikut ter-update begitu rekan menambahkan sesuatu,
   * tanpa perlu menekan tombol muat ulang.
   */
  watch(tables, onChange) {
    const channel = supabase.channel(`sharehub-${tables.join('-')}`);
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },
};

export const store = useNeon ? neonStore : REMOTE.enabled ? remoteStore : localStore;

/**
 * Jalankan `onChange` tiap kali salah satu tabel berubah dari perangkat lain.
 * Mengembalikan fungsi untuk berhenti memantau.
 */
export function watchTables(tables, onChange) {
  if (!REMOTE.enabled) return () => {};
  try {
    return store.watch(tables, onChange);
  } catch {
    return () => {};   // pemantauan hanya pemanis; kegagalannya tidak boleh merusak halaman
  }
}
