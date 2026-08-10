import { getAllSettings } from '../db.js';
import { getDefaultTemplate } from './templates.js';

/**
 * ============================================================
 *  KATALOG PLATFORM — berbagi TANPA API sama sekali
 * ============================================================
 *  Dua cara berbagi:
 *
 *  method 'intent' — platform menyediakan URL berbagi resmi.
 *      Kita buka URL itu, aplikasinya terbuka dengan isian siap,
 *      lalu PENGGUNA yang memilih tujuan & menekan kirim.
 *
 *  method 'copy'   — platform TIDAK menyediakan URL berbagi
 *      (Instagram & TikTok). Kita salin caption ke clipboard
 *      lalu buka aplikasinya; pengguna tinggal tempel.
 *
 *  Menambah platform baru cukup menambah satu entri di sini.
 */
export const PLATFORMS = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    color: '#25D366',
    method: 'intent',
    needsCopy: false,
    hint: 'Terbuka dengan pesan siap kirim — Anda tinggal pilih kontak atau grup.',
    steps: ['WhatsApp terbuka dengan pesan sudah terisi', 'Pilih kontak atau grup tujuan', 'Tekan Kirim'],
    /**
     * JANGAN diganti ke https://wa.me/?text=…
     *
     * wa.me menjawab dengan redirect 302 ke api.whatsapp.com, dan pada
     * proses redirect itu server WhatsApp merusak setiap karakter
     * non-ASCII: 🔴 dan 👉 berubah jadi � (U+FFFD). Pesan pengguna jadi
     * terlihat rusak. Sudah diverifikasi langsung ke server WhatsApp.
     *
     * api.whatsapp.com/send adalah endpoint resmi yang sama (dipakai
     * wa.me sebagai tujuan akhir), hanya tanpa redirect perusak itu.
     */
    buildUrl: ({ caption }) => `https://api.whatsapp.com/send?text=${encodeURIComponent(caption)}`,
  },
  {
    id: 'facebook',
    name: 'Facebook',
    color: '#1877F2',
    method: 'intent',
    needsCopy: true,
    hint: 'Dialog berbagi Facebook terbuka untuk memposting ke beranda Anda. Untuk grup, pakai daftar Grup Facebook.',
    steps: [
      'Caption otomatis disalin ke clipboard',
      'Dialog berbagi Facebook terbuka',
      'Tempel caption (Ctrl+V) lalu tekan Posting',
      'Untuk memposting ke grup, daftarkan grupnya di menu Grup Facebook',
    ],
    // Facebook hanya menerima parameter URL; teks harus ditempel pengguna.
    buildUrl: ({ link }) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#E1306C',
    method: 'copy',
    needsCopy: true,
    hint: 'Instagram tidak menyediakan link berbagi. Caption disalin, Anda tinggal tempel.',
    steps: [
      'Caption otomatis disalin ke clipboard',
      'Instagram terbuka di tab baru',
      'Tempel caption di Story, Bio, atau keterangan postingan',
    ],
    buildUrl: () => 'https://www.instagram.com/',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#FE2C55',
    method: 'copy',
    needsCopy: true,
    hint: 'TikTok tidak menyediakan link berbagi. Caption disalin, Anda tinggal tempel.',
    steps: [
      'Caption otomatis disalin ke clipboard',
      'TikTok terbuka di tab baru',
      'Tempel caption di bio, komentar, atau keterangan video',
    ],
    buildUrl: () => 'https://www.tiktok.com/',
  },
];

const BY_ID = new Map(PLATFORMS.map((p) => [p.id, p]));

export const hasPlatform = (id) => BY_ID.has(id);

/** Metadata aman untuk frontend (tanpa fungsi). */
export function platformCatalog() {
  return PLATFORMS.map(({ buildUrl, ...meta }) => ({ ...meta }));
}

/* ------------------------------- caption --------------------------------- */

export function renderTemplate(body, vars) {
  return String(body || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) =>
    vars[key] === undefined || vars[key] === null ? '' : String(vars[key])
  );
}

export function templateVars({ title, description, link, brand }) {
  const now = new Date();
  return {
    title: title || '',
    description: description || '',
    link: link || '',
    brand: brand || 'Share Hub',
    date: now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    time: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
  };
}

/** Caption khusus satu platform, memakai template default platform tersebut. */
export function buildCaption(platformId, { title, description, link, brand }) {
  const tpl = getDefaultTemplate(platformId);
  return renderTemplate(tpl.body, templateVars({ title, description, link, brand }))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* -------------------------------- validasi -------------------------------- */

export function validateLink(link) {
  const value = String(link || '').trim();
  if (!value) return { ok: false, error: 'Link live wajib diisi' };
  if (!/^https?:\/\//i.test(value)) return { ok: false, error: 'Link harus diawali http:// atau https://' };
  let url;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: 'Format link tidak valid' };
  }
  if (!url.hostname.includes('.')) return { ok: false, error: 'Nama domain pada link tidak valid' };
  return { ok: true, link: value };
}

/* ------------------------------ pembangun ------------------------------- */

/**
 * Menyiapkan semua yang dibutuhkan frontend untuk membagikan satu link
 * ke beberapa platform sekaligus.
 */
export function buildShareTargets({ title, description, link, platforms, captions = {} } = {}) {
  const check = validateLink(link);
  if (!check.ok) return { ok: false, error: check.error };

  const settings = getAllSettings();
  const wanted = (Array.isArray(platforms) && platforms.length ? platforms : settings.default_platforms.split(','))
    .map((p) => String(p).trim())
    .filter((p) => BY_ID.has(p));

  if (wanted.length === 0) return { ok: false, error: 'Pilih minimal satu platform tujuan' };

  const targets = wanted.map((id) => {
    const p = BY_ID.get(id);
    const caption =
      typeof captions[id] === 'string' && captions[id].trim()
        ? captions[id]
        : buildCaption(id, { title, description, link: check.link, brand: settings.brand_name });

    return {
      platform: p.id,
      name: p.name,
      color: p.color,
      method: p.method,
      needsCopy: p.needsCopy,
      hint: p.hint,
      steps: p.steps,
      caption,
      copyText: p.needsCopy ? caption : '',
      url: p.buildUrl({ caption, link: check.link }),
    };
  });

  return { ok: true, link: check.link, targets };
}
