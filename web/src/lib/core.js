/**
 * ============================================================
 *  LOGIKA INTI — murni, tanpa browser & tanpa server
 * ============================================================
 *  Berkas ini sengaja bebas dari localStorage, window, dan fetch
 *  supaya bisa diuji langsung dari Node maupun dipakai di browser.
 *
 *  Menambah platform baru cukup menambah satu entri di PLATFORMS.
 */

/* ------------------------------ platform --------------------------------- */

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
    steps: ['Caption otomatis disalin ke clipboard', 'Instagram terbuka di tab baru', 'Tempel caption di Story, Bio, atau keterangan postingan'],
    buildUrl: () => 'https://www.instagram.com/',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#FE2C55',
    method: 'copy',
    needsCopy: true,
    hint: 'TikTok tidak menyediakan link berbagi. Caption disalin, Anda tinggal tempel.',
    steps: ['Caption otomatis disalin ke clipboard', 'TikTok terbuka di tab baru', 'Tempel caption di bio, komentar, atau keterangan video'],
    buildUrl: () => 'https://www.tiktok.com/',
  },
];

const BY_ID = new Map(PLATFORMS.map((p) => [p.id, p]));
export const hasPlatform = (id) => BY_ID.has(id);
export const getPlatform = (id) => BY_ID.get(id);

/** Metadata aman untuk komponen UI (tanpa fungsi). */
export const platformCatalog = () => PLATFORMS.map(({ buildUrl, ...meta }) => ({ ...meta }));

export const TEMPLATE_PLATFORMS = ['all', 'whatsapp', 'facebook', 'instagram', 'tiktok'];

/**
 * Isian otomatis ditulis dalam Bahasa Indonesia di dalam kurung siku —
 * [Judul], [Link], dst — supaya pengguna awam langsung paham begitu
 * melihatnya, tanpa perlu tahu istilah "variabel" atau sintaks {{ }}.
 */
export const TEMPLATE_VARIABLES = [
  { key: 'title', token: '[Judul]', label: 'Judul' },
  { key: 'description', token: '[Deskripsi]', label: 'Deskripsi' },
  { key: 'link', token: '[Link]', label: 'Link Live' },
  { key: 'brand', token: '[Brand]', label: 'Nama Brand' },
  { key: 'date', token: '[Tanggal]', label: 'Tanggal' },
  { key: 'time', token: '[Jam]', label: 'Jam' },
];

/** Kata dalam kurung siku -> nama data yang mengisinya. */
const TOKEN_ALIAS = {
  judul: 'title',
  deskripsi: 'description',
  keterangan: 'description',
  link: 'link',
  tautan: 'link',
  brand: 'brand',
  tanggal: 'date',
  jam: 'time',
  waktu: 'time',
};

export const DEFAULT_SETTINGS = {
  brand_name: 'Share Hub',
  default_platforms: 'whatsapp,facebook,instagram,tiktok',
  copy_on_share: '1',
  share_mode: 'queue',
  include_fb_groups: '1',
  theme: 'dark',
};

export const SEED_TEMPLATES = [
  { platform: 'all', name: 'Pengumuman Umum', body: '🔴 LIVE SEKARANG!\n\n[Judul]\n\n[Deskripsi]\n\nTonton di sini 👉 [Link]', is_default: true },
  { platform: 'whatsapp', name: 'WhatsApp — Singkat', body: '🔴 *LIVE SEKARANG*\n\n*[Judul]*\n\n[Deskripsi]\n\nGabung sekarang 👉 [Link]', is_default: true },
  { platform: 'facebook', name: 'Facebook — Post', body: '🔴 LIVE SEKARANG: [Judul]\n\n[Deskripsi]\n\nTonton: [Link]', is_default: true },
  {
    platform: 'instagram',
    name: 'Instagram — Caption',
    body: '🔴 Kita LIVE! [Judul]\n\n[Deskripsi]\n\nLink ada di bio 👆\n[Link]\n\n#live #streaming',
    is_default: true,
  },
  { platform: 'tiktok', name: 'TikTok — Caption', body: '🔴 LIVE! [Judul]\n\n[Link]\n\n#live #fyp #foryou', is_default: true },
];

const FALLBACK_TEMPLATE = SEED_TEMPLATES[0];

/* ------------------------------- caption --------------------------------- */

export function renderTemplate(body, vars) {
  const fill = (key) => (vars[key] === undefined || vars[key] === null ? '' : String(vars[key]));

  return (
    String(body || '')
      // Bentuk lama {{title}} — tetap didukung agar data lama tidak rusak
      .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => fill(key))
      // Bentuk ramah [Judul]. Kurung siku yang bukan isian dibiarkan apa adanya.
      .replace(/\[\s*([A-Za-zÀ-ÿ]+)\s*\]/g, (match, word) => {
        const key = TOKEN_ALIAS[word.toLowerCase()];
        return key ? fill(key) : match;
      })
  );
}

export function templateVars({ title, description, link, brand } = {}, now = new Date()) {
  return {
    title: title || '',
    description: description || '',
    link: link || '',
    brand: brand || 'Share Hub',
    date: now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    time: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
  };
}

/** Template default untuk sebuah platform, jatuh ke 'all', lalu ke bawaan. */
export function pickTemplate(templates, platform) {
  const list = templates || [];
  return (
    list.find((t) => t.platform === platform && t.is_default) ||
    list.find((t) => t.platform === platform) ||
    list.find((t) => t.platform === 'all' && t.is_default) ||
    list.find((t) => t.platform === 'all') ||
    FALLBACK_TEMPLATE
  );
}

export function buildCaption(templates, platformId, vars) {
  const tpl = pickTemplate(templates, platformId);
  let out = renderTemplate(tpl.body, templateVars(vars))
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  /*
   * Pengaman: pengguna boleh menulis pesan bebas tanpa menyisipkan isian
   * otomatis apa pun. Kalau linknya jadi tidak ikut, pesan itu kehilangan
   * gunanya — jadi kita tambahkan sendiri di akhir.
   */
  const link = String(vars?.link || '').trim();
  if (link && !out.includes(link)) {
    out = out ? `${out}\n\n${link}` : link;
  }
  return out;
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

/**
 * Terima berbagai bentuk masukan lalu rapikan jadi URL grup yang benar.
 *
 * Facebook memberi DUA bentuk link yang berbeda, keduanya sah:
 *
 *  1. Alamat asli grup — terlihat di address bar browser
 *       facebook.com/groups/jualanjakarta   -> dirapikan
 *       m.facebook.com/groups/123/?ref=xyz  -> dirapikan
 *       123456789 (ID polos)                -> dilengkapi
 *
 *  2. Link berbagi pendek — keluar dari tombol "Bagikan" di aplikasi HP
 *       facebook.com/share/g/1A2b3C4d5E/    -> dibiarkan apa adanya
 *     Bentuk ini tidak memuat /groups/ dan tidak bisa diterjemahkan
 *     tanpa memanggil Facebook, tapi tetap mengarah ke grup yang benar
 *     saat dibuka — dan hanya itu yang kita butuhkan.
 */
export function normalizeGroupUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ok: false, error: 'Link atau ID grup wajib diisi' };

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

  const host = parsed.hostname;
  const isFacebook = /(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/i.test(host);
  if (!isFacebook) {
    return { ok: false, error: 'Link harus berasal dari facebook.com' };
  }

  // Bentuk 1: alamat asli grup
  const groupMatch = parsed.pathname.match(/\/groups\/([^/?#]+)/i);
  if (groupMatch) {
    return { ok: true, url: `https://www.facebook.com/groups/${groupMatch[1]}` };
  }

  // Bentuk 2: link berbagi pendek untuk grup
  const shareGroup = parsed.pathname.match(/\/share\/g\/([^/?#]+)/i);
  if (shareGroup) {
    return { ok: true, url: `https://www.facebook.com/share/g/${shareGroup[1]}`, shortLink: true };
  }

  // Link berbagi tapi bukan untuk grup — beri tahu persis salahnya di mana
  const shareOther = parsed.pathname.match(/\/share\/([a-z]+)\//i);
  if (shareOther) {
    const jenis = { p: 'postingan', v: 'video', r: 'reel' }[shareOther[1].toLowerCase()] || 'sesuatu yang lain';
    return {
      ok: false,
      error: `Itu link berbagi untuk ${jenis}, bukan grup. Buka grupnya dulu, baru tekan Bagikan → Salin tautan.`,
    };
  }

  return {
    ok: false,
    error:
      'Link grup tidak dikenali. Yang diterima: alamat grup (facebook.com/groups/…) atau link berbagi grup (facebook.com/share/g/…).',
  };
}

export function validateTemplate({ platform, name, body }) {
  const errors = [];
  if (!String(platform || '').trim()) errors.push('Platform wajib dipilih');
  else if (!TEMPLATE_PLATFORMS.includes(String(platform))) errors.push(`Platform "${platform}" tidak dikenal`);
  if (!String(name || '').trim()) errors.push('Nama template wajib diisi');
  if (!String(body || '').trim()) errors.push('Isi pesan wajib diisi');
  if (String(body || '').length > 4000) errors.push('Isi pesan maksimal 4000 karakter');
  return errors;
}

export function validateSettings(incoming) {
  const errors = [];
  const applied = {};
  for (const [key, value] of Object.entries(incoming || {})) {
    if (!(key in DEFAULT_SETTINGS)) {
      errors.push(`Pengaturan "${key}" tidak dikenal`);
      continue;
    }
    const str = String(value ?? '');
    if (key === 'brand_name' && !str.trim()) {
      errors.push('Nama brand tidak boleh kosong');
      continue;
    }
    if (key === 'default_platforms') {
      const list = str.split(',').map((s) => s.trim()).filter(Boolean);
      if (list.length === 0) {
        errors.push('Pilih minimal satu platform default');
        continue;
      }
      const unknown = list.filter((p) => !hasPlatform(p));
      if (unknown.length) {
        errors.push(`Platform tidak dikenal: ${unknown.join(', ')}`);
        continue;
      }
      applied[key] = list.join(',');
      continue;
    }
    if (key === 'share_mode' && !['queue', 'all'].includes(str)) {
      errors.push('Mode berbagi harus "queue" (satu per satu) atau "all" (semua sekaligus)');
      continue;
    }
    if ((key === 'copy_on_share' || key === 'include_fb_groups') && !['0', '1'].includes(str)) {
      errors.push(`Nilai "${key}" tidak valid`);
      continue;
    }
    if (key === 'theme' && !['dark', 'light'].includes(str)) {
      errors.push('Nilai "theme" tidak valid');
      continue;
    }
    applied[key] = str;
  }
  return { errors, applied };
}

/* ------------------------------ pembangun -------------------------------- */

/**
 * Menyiapkan semua yang dibutuhkan UI untuk membagikan satu link
 * ke beberapa platform sekaligus.
 */
export function buildShareTargets({ title, description, link, platforms, captions = {}, templates = [], settings = DEFAULT_SETTINGS } = {}) {
  const check = validateLink(link);
  if (!check.ok) return { ok: false, error: check.error };

  const source = Array.isArray(platforms) && platforms.length ? platforms : String(settings.default_platforms || '').split(',');
  const wanted = source.map((p) => String(p).trim()).filter((p) => BY_ID.has(p));
  if (wanted.length === 0) return { ok: false, error: 'Pilih minimal satu platform tujuan' };

  const targets = wanted.map((id) => {
    const p = BY_ID.get(id);
    const caption =
      typeof captions[id] === 'string' && captions[id].trim()
        ? captions[id]
        : buildCaption(templates, id, { title, description, link: check.link, brand: settings.brand_name });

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
