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

/* ------------------------ impor grup dari berkas -------------------------- */

/**
 * Pembaca CSV yang memaklumi kebiasaan nyata pengguna:
 *
 *  - Excel berbahasa Indonesia menyimpan CSV dengan pemisah TITIK KOMA,
 *    bukan koma. Pemisahnya karena itu ditebak dari baris pertama.
 *  - Berkas dari Excel diawali BOM tak terlihat yang, kalau tidak dibuang,
 *    membuat judul kolom pertama tidak pernah cocok.
 *  - Sel yang mengandung koma ditulis dalam tanda kutip, dan kutip di dalam
 *    sel ditulis dobel ("").
 */
export function parseCsv(text) {
  const raw = String(text || '').replace(/^﻿/, '');
  if (!raw.trim()) return [];

  const firstLine = raw.split(/\r?\n/)[0] || '';
  const count = (ch) => (firstLine.match(new RegExp(`\\${ch}`, 'g')) || []).length;
  const delimiter = [';', '\t', ','].sort((a, b) => count(b) - count(a))[0];

  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];

    if (quoted) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);

  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

/** Kata yang mungkin dipakai orang sebagai judul kolom. */
const KOLOM_NAMA = ['nama grup', 'nama_grup', 'namagrup', 'nama', 'grup', 'group', 'group name', 'name'];
const KOLOM_KATEGORI = ['kategori', 'category', 'kelompok', 'jenis'];
const KOLOM_LINK = ['link', 'url', 'tautan', 'alamat', 'link grup', 'link_grup', 'address'];

const looksLikeUrl = (v) => /facebook\.com|fb\.com|fb\.me|^https?:\/\//i.test(String(v || ''));

/**
 * Ubah baris mentah berkas (CSV maupun Excel) menjadi daftar grup.
 *
 * Baris judul dikenali kalau isinya cocok dengan nama kolom yang lazim —
 * dan urutan kolom mengikuti judul itu, jadi pengguna boleh menyusun
 * kolomnya dengan urutan mana pun. Tanpa baris judul, urutannya dianggap
 * sesuai yang diminta: nama grup, kategori, link.
 */
export function mapGroupRows(rows) {
  const table = (Array.isArray(rows) ? rows : [])
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
    .filter((r) => r.some(Boolean));

  if (!table.length) return { ok: false, error: 'Berkas kosong — tidak ada baris yang bisa dibaca' };

  let index = { name: 0, category: 1, url: 2 };
  let body = table;

  const head = table[0].map((c) => c.toLowerCase());
  const at = (list) => head.findIndex((c) => list.includes(c));
  const iName = at(KOLOM_NAMA);
  const iCat = at(KOLOM_KATEGORI);
  const iUrl = at(KOLOM_LINK);

  if (iName !== -1 || iUrl !== -1) {
    index = { name: iName, category: iCat, url: iUrl };
    body = table.slice(1);
  } else if (table[0].some(looksLikeUrl)) {
    // Tanpa baris judul: kolom link dicari dari isinya supaya urutan
    // yang tertukar tetap terbaca dengan benar.
    const pos = table[0].findIndex(looksLikeUrl);
    if (pos !== 2) index = { name: pos === 0 ? 1 : 0, category: -1, url: pos };
  }

  if (index.url === -1) {
    return {
      ok: false,
      error: 'Kolom link tidak ditemukan. Pastikan ada kolom berjudul "link" yang berisi alamat grup Facebook.',
    };
  }

  // Nomor baris dihitung sesuai yang terlihat di Excel, termasuk baris judul.
  const lineOf = (i) => i + 1 + (table.length - body.length);

  const groups = [];
  const problems = [];
  body.forEach((r, i) => {
    const pick = (n) => (n >= 0 && n < r.length ? r[n] : '');
    const url = pick(index.url);
    const name = pick(index.name);
    const category = pick(index.category);

    if (!url && !name) return;   // baris kosong di tengah berkas
    if (!url) {
      problems.push(`Baris ${lineOf(i)}: kolom link kosong`);
      return;
    }
    groups.push({ name: name || url, category, url });
  });

  if (!groups.length) {
    return { ok: false, error: problems[0] || 'Tidak ada baris berisi link grup yang bisa diimpor' };
  }
  return { ok: true, groups, problems };
}

/** Contoh berkas CSV — dipakai tombol "Unduh Contoh" agar formatnya jelas. */
export function sampleGroupCsv() {
  return [
    'nama grup,kategori,link',
    'Jual Beli Jakarta,Jual Beli,https://www.facebook.com/groups/jualbelijakarta',
    'Komunitas Fashion Bandung,Fashion,https://www.facebook.com/groups/fashionbandung',
    'Info Loker Surabaya,Lowongan Kerja,https://www.facebook.com/share/g/1A2b3C4d5E',
  ].join('\n');
}

/* --------------------------- pencarian grup ------------------------------- */

/**
 * Facebook tidak menyediakan API pencarian grup untuk aplikasi luar, dan
 * halaman hasilnya butuh sesi login pengguna. Yang bisa dilakukan tanpa API:
 * MENYUSUN kata kunci yang tepat lalu membuka halaman pencarian grup milik
 * Facebook sendiri — persis seperti pengguna mengetik di kolom cari, hanya
 * saja kata kuncinya sudah dirakit dari pilihan kategori & lokasi.
 *
 * Filter lokasi Facebook tidak bisa disetel lewat URL (parameternya berubah-
 * ubah dan tidak didokumentasikan), jadi lokasi disisipkan sebagai kata kunci.
 * Itu justru cara yang dipakai orang sehari-hari: "jual beli bandung".
 */
export const GROUP_SEARCH_CATEGORIES = [
  { id: 'jualbeli', label: 'Jual Beli', keyword: 'jual beli' },
  { id: 'gaming', label: 'Gaming', keyword: 'gaming' },
  { id: 'fashion', label: 'Fashion', keyword: 'fashion' },
  { id: 'kuliner', label: 'Kuliner', keyword: 'kuliner' },
  { id: 'otomotif', label: 'Otomotif', keyword: 'otomotif' },
  { id: 'elektronik', label: 'Elektronik & HP', keyword: 'jual beli hp elektronik' },
  { id: 'properti', label: 'Properti', keyword: 'properti rumah' },
  { id: 'loker', label: 'Lowongan Kerja', keyword: 'lowongan kerja' },
  { id: 'kecantikan', label: 'Kecantikan', keyword: 'skincare kecantikan' },
  { id: 'ibuanak', label: 'Ibu & Anak', keyword: 'ibu dan anak' },
  { id: 'umkm', label: 'UMKM & Bisnis', keyword: 'umkm bisnis online' },
  { id: 'reseller', label: 'Reseller & Dropship', keyword: 'reseller dropship' },
  { id: 'live', label: 'Promosi Live', keyword: 'promosi live streaming' },
  { id: 'hobi', label: 'Hobi & Komunitas', keyword: 'komunitas hobi' },
  { id: 'olahraga', label: 'Olahraga', keyword: 'olahraga' },
  { id: 'wisata', label: 'Traveling', keyword: 'wisata traveling' },
  { id: 'hewan', label: 'Hewan Peliharaan', keyword: 'hewan peliharaan' },
  { id: 'pertanian', label: 'Pertanian', keyword: 'pertanian petani' },
  { id: 'edukasi', label: 'Edukasi', keyword: 'edukasi belajar' },
  { id: 'musik', label: 'Musik & Hiburan', keyword: 'musik hiburan' },
];

const CATEGORY_BY_ID = new Map(GROUP_SEARCH_CATEGORIES.map((c) => [c.id, c]));
export const getSearchCategory = (id) => CATEGORY_BY_ID.get(id) || null;

/** Kota yang paling sering dipakai — tampil sebagai tombol cepat. */
export const GROUP_SEARCH_LOCATIONS_POPULER = [
  'Jakarta',
  'Bandung',
  'Surabaya',
  'Medan',
  'Semarang',
  'Yogyakarta',
  'Bekasi',
  'Tangerang',
  'Depok',
  'Bogor',
  'Makassar',
  'Bali',
];

/**
 * Pilihan "seluruh Indonesia" — untuk grup berskala nasional yang memang
 * menamai dirinya "… Indonesia" (mis. "Jual Beli Mobil Indonesia").
 *
 * Beda dengan mengosongkan lokasi: kosong berarti tanpa batasan sama sekali,
 * sedangkan ini justru menyaring grup yang menyebut Indonesia di namanya.
 */
export const GROUP_SEARCH_LOCATION_NASIONAL = { label: 'Seluruh Indonesia', value: 'Indonesia' };

const KOTA_LAIN = [
  'Ambon',
  'Balikpapan',
  'Banda Aceh',
  'Bandar Lampung',
  'Banjarmasin',
  'Batam',
  'Cirebon',
  'Denpasar',
  'Jayapura',
  'Jember',
  'Kediri',
  'Kupang',
  'Madiun',
  'Magelang',
  'Malang',
  'Manado',
  'Mataram',
  'Padang',
  'Palembang',
  'Palu',
  'Pekanbaru',
  'Pontianak',
  'Purwokerto',
  'Samarinda',
  'Serang',
  'Sidoarjo',
  'Solo',
  'Sukabumi',
  'Tasikmalaya',
  'Ternate',
];

/** 38 provinsi — banyak grup daerah memakai nama provinsi, bukan nama kota. */
export const GROUP_SEARCH_PROVINSI = [
  'Aceh',
  'Bali',
  'Banten',
  'Bengkulu',
  'DI Yogyakarta',
  'DKI Jakarta',
  'Gorontalo',
  'Jambi',
  'Jawa Barat',
  'Jawa Tengah',
  'Jawa Timur',
  'Kalimantan Barat',
  'Kalimantan Selatan',
  'Kalimantan Tengah',
  'Kalimantan Timur',
  'Kalimantan Utara',
  'Kepulauan Bangka Belitung',
  'Kepulauan Riau',
  'Lampung',
  'Maluku',
  'Maluku Utara',
  'Nusa Tenggara Barat',
  'Nusa Tenggara Timur',
  'Papua',
  'Papua Barat',
  'Papua Barat Daya',
  'Papua Pegunungan',
  'Papua Selatan',
  'Papua Tengah',
  'Riau',
  'Sulawesi Barat',
  'Sulawesi Selatan',
  'Sulawesi Tengah',
  'Sulawesi Tenggara',
  'Sulawesi Utara',
  'Sumatera Barat',
  'Sumatera Selatan',
  'Sumatera Utara',
];

/** Nama pulau dipakai apa adanya oleh banyak grup: "Reseller Sumatera". */
const PULAU = ['Jawa', 'Sumatera', 'Kalimantan', 'Sulawesi', 'Papua', 'Nusa Tenggara'];

/**
 * Daftar lengkap untuk saran ketik (datalist). Disusun lewat Set supaya nama
 * yang muncul di lebih dari satu kelompok — Bali kota sekaligus provinsi,
 * Papua provinsi sekaligus pulau — tidak tampil dua kali.
 */
export const GROUP_SEARCH_LOCATIONS = [
  ...new Set([
    GROUP_SEARCH_LOCATION_NASIONAL.value,
    ...GROUP_SEARCH_LOCATIONS_POPULER,
    ...KOTA_LAIN,
    ...GROUP_SEARCH_PROVINSI,
    ...PULAU,
  ]),
];

/**
 * Beberapa cara orang menamai grupnya. Satu kata kunci saja sering kurang:
 * grup yang sama bisa bernama "Jual Beli Bandung", "Komunitas Jual Beli
 * Bandung", atau "Info Jual Beli Bandung". Jadi disiapkan beberapa variasi.
 */
export const GROUP_SEARCH_PREFIXES = [
  { id: 'polos', label: 'Apa adanya', prefix: '' },
  { id: 'grup', label: 'Diawali "grup"', prefix: 'grup' },
  { id: 'komunitas', label: 'Diawali "komunitas"', prefix: 'komunitas' },
  { id: 'info', label: 'Diawali "info"', prefix: 'info' },
];

export function buildGroupSearchQuery({ category = '', location = '', keyword = '', prefix = '' } = {}) {
  return [prefix, category, keyword, location]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** Halaman pencarian grup milik Facebook — tab "Grup" langsung terpilih. */
export function facebookGroupSearchUrl(query) {
  return `https://www.facebook.com/search/groups/?q=${encodeURIComponent(String(query || '').trim())}`;
}

/**
 * Rakit satu pencarian utama + variasi kata kuncinya.
 * `category` di sini sudah berupa kata kunci (bukan id).
 */
export function buildGroupSearch({ category = '', location = '', keyword = '' } = {}) {
  const query = buildGroupSearchQuery({ category, location, keyword });
  if (!query) {
    return { ok: false, error: 'Pilih kategori dulu, atau ketik kata kunci sendiri' };
  }

  const seen = new Set();
  const variants = [];
  for (const p of GROUP_SEARCH_PREFIXES) {
    const q = buildGroupSearchQuery({ category, location, keyword, prefix: p.prefix });
    if (!q || seen.has(q)) continue;
    seen.add(q);
    variants.push({ id: p.id, label: p.label, query: q, url: facebookGroupSearchUrl(q) });
  }

  return { ok: true, query, url: facebookGroupSearchUrl(query), variants };
}

export function validatePreset({ title, description, link }) {
  const errors = [];
  const t = String(title || '').trim();
  if (!t) errors.push('Judul wajib diisi');
  if (t.length > 140) errors.push('Judul maksimal 140 karakter');
  if (String(description || '').length > 500) errors.push('Deskripsi maksimal 500 karakter');
  const l = String(link || '').trim();
  if (l) {
    const checked = validateLink(l);
    if (!checked.ok) errors.push(checked.error);
  }
  return errors;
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
