/**
 * Uji logika inti Share Hub.
 * Jalankan: npm test
 *
 * Aplikasi ini statis — tidak ada server untuk ditembak. Jadi logika
 * murninya (pembuat link berbagi, caption, validasi) diuji langsung
 * dari Node dengan mengimpor modulnya.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const core = await import(path.join(__dirname, '..', 'web', 'src', 'lib', 'core.js'));

const {
  PLATFORMS,
  platformCatalog,
  hasPlatform,
  buildShareTargets,
  buildCaption,
  pickTemplate,
  renderTemplate,
  templateVars,
  validateLink,
  normalizeGroupUrl,
  validateTemplate,
  validateSettings,
  SEED_TEMPLATES,
  DEFAULT_SETTINGS,
  GROUP_SEARCH_CATEGORIES,
  GROUP_SEARCH_LOCATIONS,
  GROUP_SEARCH_LOCATIONS_POPULER,
  GROUP_SEARCH_LOCATION_NASIONAL,
  GROUP_SEARCH_PROVINSI,
  buildGroupSearch,
  buildGroupSearchQuery,
  facebookGroupSearchUrl,
  getSearchCategory,
  parseCsv,
  mapGroupRows,
  sampleGroupCsv,
  validatePreset,
} = core;

let passed = 0;
let failed = 0;
const failures = [];
let group = '';

const c = { reset: '\x1b[0m', dim: '\x1b[2m', green: '\x1b[32m', red: '\x1b[31m', cyan: '\x1b[36m', bold: '\x1b[1m' };

function section(name) {
  group = name;
  console.log(`\n${c.bold}${c.cyan}── ${name}${c.reset}`);
}

function check(label, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  ${c.green}✓${c.reset} ${label}`);
  } else {
    failed++;
    failures.push(`[${group}] ${label}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ${c.red}✗ ${label}${c.reset}${detail ? `\n      ${c.dim}${detail}${c.reset}` : ''}`);
  }
}

const TEMPLATES = SEED_TEMPLATES.map((t, i) => ({ id: i + 1, ...t }));
const LINK = 'https://www.facebook.com/tokosaya/videos/1234567890';
const build = (over = {}) =>
  buildShareTargets({ link: LINK, templates: TEMPLATES, settings: DEFAULT_SETTINGS, ...over });

console.log(`${c.bold}Share Hub — Uji Logika Inti${c.reset}`);
console.log(`${c.dim}Tanpa server: modul diimpor langsung${c.reset}`);

/* ------------------------------ 1. Platform ------------------------------- */
section('Katalog Platform');
{
  const cat = platformCatalog();
  const byId = Object.fromEntries(cat.map((p) => [p.id, p]));
  check('tersedia 4 platform', cat.length === 4, `${cat.length}`);
  check('WhatsApp memakai link berbagi langsung', byId.whatsapp?.method === 'intent');
  check('WhatsApp tidak perlu salin caption', byId.whatsapp?.needsCopy === false);
  check('Facebook perlu salin caption (FB abaikan parameter teks)', byId.facebook?.needsCopy === true);
  check('Instagram pakai metode salin', byId.instagram?.method === 'copy');
  check('TikTok pakai metode salin', byId.tiktok?.method === 'copy');
  check('setiap platform punya panduan langkah', cat.every((p) => Array.isArray(p.steps) && p.steps.length > 0));
  check('katalog tidak membocorkan fungsi internal', cat.every((p) => p.buildUrl === undefined));
  check('hasPlatform mengenali yang sah & menolak yang palsu', hasPlatform('tiktok') && !hasPlatform('friendster'));
}

/* --------------------------- 2. Pembuat link ------------------------------ */
section('Pembuat Link Berbagi');
{
  const r = build({ title: 'Promo Jumat', description: 'Diskon 50%' });
  check('membangun 4 tujuan dari platform default', r.ok && r.targets.length === 4, JSON.stringify(r.error));

  const wa = r.targets.find((t) => t.platform === 'whatsapp');
  check('URL WhatsApp memakai endpoint yang tidak merusak emoji', wa.url.startsWith('https://api.whatsapp.com/send?text='), wa.url.slice(0, 50));
  check('URL WhatsApp BUKAN wa.me (redirect-nya merusak emoji jadi �)', !wa.url.includes('wa.me'), wa.url.slice(0, 50));
  check('caption & link tertanam di URL WhatsApp', wa.url.includes(encodeURIComponent('Promo Jumat')) && wa.url.includes(encodeURIComponent(LINK)));

  const fb = r.targets.find((t) => t.platform === 'facebook');
  check('URL Facebook memakai sharer resmi', fb.url === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(LINK)}`, fb.url);
  check('caption Facebook disiapkan untuk disalin', fb.copyText.length > 0);

  const ig = r.targets.find((t) => t.platform === 'instagram');
  const tt = r.targets.find((t) => t.platform === 'tiktok');
  check('Instagram diarahkan ke instagram.com', ig.url === 'https://www.instagram.com/', ig.url);
  check('TikTok diarahkan ke tiktok.com', tt.url === 'https://www.tiktok.com/', tt.url);
  check('tiap platform punya caption berbeda', new Set(r.targets.map((t) => t.caption)).size === 4);
  check('caption Instagram memakai gaya khasnya', ig.caption.includes('Link ada di bio'), ig.caption.slice(0, 50));
  check('caption TikTok memakai tagar khasnya', tt.caption.includes('#fyp'), tt.caption.slice(0, 50));
}
{
  const r = build({ platforms: ['whatsapp'] });
  check('bisa memilih sebagian platform saja', r.ok && r.targets.length === 1 && r.targets[0].platform === 'whatsapp');
}
{
  const r = build({ platforms: ['whatsapp', 'platform-halu'] });
  check('platform tidak dikenal diabaikan, sisanya jalan', r.ok && r.targets.length === 1);
}
{
  const r = build({ platforms: ['platform-halu'] });
  check('semua platform tidak dikenal → gagal dengan pesan', !r.ok && /minimal satu platform/i.test(r.error), r.error);
}
{
  const r = build({ platforms: ['whatsapp'], captions: { whatsapp: 'Caption sendiri {{tidak diproses}}' } });
  check('caption custom dipakai apa adanya', r.targets[0].caption === 'Caption sendiri {{tidak diproses}}', r.targets[0].caption);
  check('URL ikut memakai caption custom', r.targets[0].url.includes(encodeURIComponent('Caption sendiri')));
}
{
  const r = build({ platforms: ['whatsapp'], captions: { whatsapp: '   ' } });
  check('caption custom kosong/spasi diabaikan, kembali ke template', r.targets[0].caption.includes('LIVE'), r.targets[0].caption.slice(0, 40));
}

/* ------------------------------ 3. Emoji ---------------------------------- */
section('Emoji pada URL (regresi wa.me)');
{
  const r = build({ platforms: ['whatsapp'], captions: { whatsapp: '🔴 Halo 👉 dunia' } });
  const decoded = decodeURIComponent(r.targets[0].url.split('text=')[1]);
  check('emoji tetap utuh saat di-decode kembali', decoded.includes('🔴') && decoded.includes('👉'), JSON.stringify(decoded));
  check('emoji di-encode sebagai UTF-8 yang benar', r.targets[0].url.includes('%F0%9F%94%B4'), r.targets[0].url.slice(0, 60));
  check('tidak ada karakter pengganti U+FFFD', !decoded.includes('�'));
}

/* ---------------------------- 4. Validasi link ---------------------------- */
section('Validasi Link');
{
  const cases = [
    ['', false, 'wajib diisi'],
    ['facebook.com/live', false, 'http'],
    ['https://localhost', false, 'domain'],
    ['https:// spasi .com', false, ''],
    ['ftp://contoh.com/live', false, 'http'],
    ['https://contoh.com/live', true, ''],
    ['http://contoh.com/live', true, ''],
  ];
  for (const [input, expectOk, expectMsg] of cases) {
    const r = validateLink(input);
    const label = `"${input || '(kosong)'}" → ${expectOk ? 'diterima' : 'ditolak'}`;
    check(label, r.ok === expectOk && (!expectMsg || new RegExp(expectMsg, 'i').test(r.error || '')), JSON.stringify(r));
  }
}
{
  const tricky = 'https://contoh.com/live?a=1&b=2#bagian';
  const r = build({ link: tricky, platforms: ['facebook'] });
  check('link dengan &, ?, # ter-encode dengan benar', r.targets[0].url === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(tricky)}`, r.targets[0].url);
}

/* --------------------------- 5. Caption & template ------------------------ */
section('Caption & Template');
{
  const out = renderTemplate('Judul [Judul] | Link [Link] | Brand [Brand]', templateVars({ title: 'A', link: 'B', brand: 'C' }));
  check('isian [Judul]/[Link]/[Brand] terisi', out === 'Judul A | Link B | Brand C', JSON.stringify(out));
}
{
  const out = renderTemplate('Lama {{title}} & baru [Judul]', templateVars({ title: 'A' }));
  check('bentuk lama {{title}} tetap didukung', out === 'Lama A & baru A', JSON.stringify(out));
}
{
  const out = renderTemplate('Harga [murah] banget [Judul]', templateVars({ title: 'A' }));
  check('kurung siku biasa tidak ikut dihapus', out === 'Harga [murah] banget A', JSON.stringify(out));
}
{
  const out = renderTemplate('Sisa {{ngawur}} di sini', templateVars({}));
  check('isian tak dikenal jadi kosong', out === 'Sisa  di sini', JSON.stringify(out));
}
{
  const out = renderTemplate('[ Judul ] dan [JUDUL]', templateVars({ title: 'A' }));
  check('spasi & huruf besar-kecil ditoleransi', out === 'A dan A', JSON.stringify(out));
}
{
  const vars = templateVars({});
  check('tanggal & jam terisi otomatis', vars.date.length > 0 && vars.time.length > 0, `${vars.date} ${vars.time}`);
}
{
  check('template platform dipilih lebih dulu', pickTemplate(TEMPLATES, 'tiktok').platform === 'tiktok');
  check('platform tanpa template jatuh ke "all"', pickTemplate(TEMPLATES.filter((t) => t.platform === 'all'), 'tiktok').platform === 'all');
  check('daftar kosong tetap memberi template cadangan', typeof pickTemplate([], 'tiktok').body === 'string');
}
{
  const caption = buildCaption([], 'whatsapp', { title: 'Cadangan', link: 'https://a.com/b' });
  check('caption tetap terbentuk walau tidak ada template sama sekali', caption.includes('Cadangan') && caption.includes('https://a.com/b'), caption);
}
{
  const caption = buildCaption(TEMPLATES, 'whatsapp', { title: 'X', description: '', link: 'https://a.com/b' });
  check('deskripsi kosong tidak meninggalkan baris kosong berlebih', !/\n{3,}/.test(caption), JSON.stringify(caption));
}
{
  // Pengguna menulis pesan bebas tanpa menyisipkan isian otomatis apa pun
  const bebas = [{ id: 1, platform: 'all', name: 'Bebas', body: 'Halo semua, mampir ya!', is_default: true }];
  const caption = buildCaption(bebas, 'whatsapp', { title: 'X', link: 'https://a.com/b' });
  check('teks bebas tanpa isian otomatis tetap membawa link', caption.includes('https://a.com/b'), JSON.stringify(caption));
  check('teks asli pengguna tidak diubah', caption.startsWith('Halo semua, mampir ya!'), JSON.stringify(caption));
}
{
  const punyaLink = [{ id: 1, platform: 'all', name: 'X', body: 'Cek [Link] sekarang', is_default: true }];
  const caption = buildCaption(punyaLink, 'whatsapp', { link: 'https://a.com/b' });
  check('link tidak digandakan bila sudah ditulis sendiri', caption.split('https://a.com/b').length - 1 === 1, JSON.stringify(caption));
}
{
  const cases = [
    [{ platform: 'youtube', name: 'x', body: 'y' }, 'tidak dikenal'],
    [{ platform: 'facebook', name: '', body: 'y' }, 'Nama template'],
    [{ platform: 'facebook', name: 'x', body: '' }, 'Isi pesan'],
    [{ platform: 'facebook', name: 'x', body: 'y'.repeat(4001) }, '4000'],
  ];
  for (const [input, expect] of cases) {
    const errs = validateTemplate(input);
    check(`template ditolak: ${expect}`, errs.some((e) => e.includes(expect)), JSON.stringify(errs));
  }
  check('template sah lolos validasi', validateTemplate({ platform: 'facebook', name: 'Oke', body: 'Halo' }).length === 0);
}

/* ---------------------------- 6. Link grup FB ----------------------------- */
section('Normalisasi Link Grup Facebook');
{
  const cases = [
    ['123456789', 'https://www.facebook.com/groups/123456789'],
    ['namagrup', 'https://www.facebook.com/groups/namagrup'],
    ['https://www.facebook.com/groups/jualbelijkt', 'https://www.facebook.com/groups/jualbelijkt'],
    ['facebook.com/groups/tanpaprotokol', 'https://www.facebook.com/groups/tanpaprotokol'],
    ['https://m.facebook.com/groups/mobil/?ref=share', 'https://www.facebook.com/groups/mobil'],
    ['https://web.facebook.com/groups/web123/', 'https://www.facebook.com/groups/web123'],
    ['https://www.facebook.com/groups/abc/posts/999', 'https://www.facebook.com/groups/abc'],
    // Link berbagi pendek dari tombol Bagikan di aplikasi HP
    ['https://www.facebook.com/share/g/1A2b3C4d5E/', 'https://www.facebook.com/share/g/1A2b3C4d5E'],
    ['facebook.com/share/g/XyZ123', 'https://www.facebook.com/share/g/XyZ123'],
    ['https://www.facebook.com/share/g/AbC/?mibextid=xyz', 'https://www.facebook.com/share/g/AbC'],
  ];
  for (const [input, expected] of cases) {
    const r = normalizeGroupUrl(input);
    check(`"${input.slice(0, 42)}" dirapikan`, r.ok && r.url === expected, JSON.stringify(r));
  }
}
{
  const bad = [
    ['', 'wajib diisi'],
    ['https://www.facebook.com/tokosaya', 'tidak dikenali'],
    ['https://instagram.com/groups/x', 'facebook.com'],
    ['https://contoh.com/groups/x', 'facebook.com'],
    // Link berbagi tapi menunjuk ke konten, bukan grup
    ['https://www.facebook.com/share/p/AbC123/', 'postingan'],
    ['https://www.facebook.com/share/v/AbC123/', 'video'],
    ['https://www.facebook.com/share/r/AbC123/', 'reel'],
  ];
  for (const [input, expect] of bad) {
    const r = normalizeGroupUrl(input);
    check(`"${input.slice(0, 42) || '(kosong)'}" ditolak dengan pesan tepat`, !r.ok && new RegExp(expect, 'i').test(r.error), JSON.stringify(r));
  }
}

/* ---------------------------- 7. Pengaturan ------------------------------- */
section('Validasi Pengaturan');
{
  const cases = [
    [{ kunci_ngawur: 'x' }, 'tidak dikenal'],
    [{ brand_name: '   ' }, 'tidak boleh kosong'],
    [{ default_platforms: '' }, 'minimal satu platform'],
    [{ default_platforms: 'whatsapp,ngawur' }, 'tidak dikenal'],
    [{ share_mode: 'ngawur' }, 'queue'],
    [{ copy_on_share: 'mungkin' }, 'tidak valid'],
    [{ include_fb_groups: '2' }, 'tidak valid'],
    [{ theme: 'pelangi' }, 'tidak valid'],
  ];
  for (const [input, expect] of cases) {
    const { errors } = validateSettings(input);
    check(`ditolak: ${Object.keys(input)[0]}`, errors.some((e) => new RegExp(expect, 'i').test(e)), JSON.stringify(errors));
  }
}
{
  const { errors, applied } = validateSettings({ brand_name: 'Toko Saya', default_platforms: ' whatsapp , facebook ', share_mode: 'all' });
  check('pengaturan sah diterima', errors.length === 0, JSON.stringify(errors));
  check('daftar platform dirapikan dari spasi', applied.default_platforms === 'whatsapp,facebook', applied.default_platforms);
}
{
  const r = buildShareTargets({ link: LINK, templates: TEMPLATES, settings: { ...DEFAULT_SETTINGS, default_platforms: 'whatsapp,facebook' } });
  check('platform default dari pengaturan dipakai saat platform tidak disebut', r.targets.length === 2, `${r.targets.length}`);
}

/* -------------------------- 8. Pencarian grup ----------------------------- */
section('Pencarian Grup Facebook');
{
  check('katalog kategori terisi & tiap entri punya id/label/keyword',
    GROUP_SEARCH_CATEGORIES.length > 5 && GROUP_SEARCH_CATEGORIES.every((c) => c.id && c.label && c.keyword));
  check('id kategori tidak ada yang kembar',
    new Set(GROUP_SEARCH_CATEGORIES.map((c) => c.id)).size === GROUP_SEARCH_CATEGORIES.length);
  check('kota populer semuanya ada di daftar lokasi lengkap',
    GROUP_SEARCH_LOCATIONS_POPULER.every((k) => GROUP_SEARCH_LOCATIONS.includes(k)));
  check('daftar lokasi tidak ada yang kembar',
    new Set(GROUP_SEARCH_LOCATIONS).size === GROUP_SEARCH_LOCATIONS.length);
  check('pilihan seluruh Indonesia tersedia & memakai kata kunci "Indonesia"',
    GROUP_SEARCH_LOCATION_NASIONAL.value === 'Indonesia' && /indonesia/i.test(GROUP_SEARCH_LOCATION_NASIONAL.label),
    JSON.stringify(GROUP_SEARCH_LOCATION_NASIONAL));
  check('pilihan seluruh Indonesia ikut jadi saran ketik',
    GROUP_SEARCH_LOCATIONS.includes(GROUP_SEARCH_LOCATION_NASIONAL.value));
  check('ke-38 provinsi Indonesia terdaftar', GROUP_SEARCH_PROVINSI.length === 38, `${GROUP_SEARCH_PROVINSI.length}`);
  check('semua provinsi ikut jadi saran ketik',
    GROUP_SEARCH_PROVINSI.every((p) => GROUP_SEARCH_LOCATIONS.includes(p)));
  check('provinsi ditulis lengkap, bukan singkatan ambigu',
    GROUP_SEARCH_PROVINSI.includes('Papua Barat Daya') && GROUP_SEARCH_PROVINSI.includes('Kepulauan Bangka Belitung'));
  check('getSearchCategory menemukan kategori yang ada', getSearchCategory('gaming')?.keyword === 'gaming');
  check('getSearchCategory mengembalikan null untuk id ngawur', getSearchCategory('ngawur') === null);
}
{
  check('kategori + lokasi digabung berurutan',
    buildGroupSearchQuery({ category: 'gaming', location: 'Bandung' }) === 'gaming Bandung',
    buildGroupSearchQuery({ category: 'gaming', location: 'Bandung' }));
  check('kata kunci tambahan disisipkan sebelum lokasi',
    buildGroupSearchQuery({ category: 'jual beli', keyword: 'preloved', location: 'Jakarta' }) === 'jual beli preloved Jakarta');
  check('awalan ditaruh paling depan',
    buildGroupSearchQuery({ prefix: 'komunitas', category: 'gaming', location: 'Solo' }) === 'komunitas gaming Solo');
  check('spasi berlebih dan bagian kosong dirapikan',
    buildGroupSearchQuery({ category: '  gaming   online ', location: '  ', keyword: '' }) === 'gaming online');
  check('tanpa isian apa pun menghasilkan teks kosong', buildGroupSearchQuery() === '');
  check('kata kunci dipotong pada 120 karakter',
    buildGroupSearchQuery({ keyword: 'a'.repeat(200) }).length === 120);
}
{
  const url = facebookGroupSearchUrl('jual beli & preloved Bandung');
  check('link menuju tab Grup di pencarian Facebook', url.startsWith('https://www.facebook.com/search/groups/?q='), url);
  check('karakter khusus & spasi dikodekan aman',
    url.includes('jual%20beli%20%26%20preloved%20Bandung'), url);
  check('kata kunci utuh terbaca kembali dari link',
    new URL(url).searchParams.get('q') === 'jual beli & preloved Bandung');
}
{
  const r = buildGroupSearch({ category: 'gaming', location: 'Bandung' });
  check('pencarian lengkap berhasil dirakit', r.ok === true, JSON.stringify(r));
  check('kata kunci utama tanpa awalan', r.query === 'gaming Bandung', r.query);
  check('link utama sesuai kata kunci utama', r.url === facebookGroupSearchUrl(r.query));
  check('tersedia beberapa variasi kata kunci', r.variants.length === 4, `${r.variants.length}`);
  check('variasi pertama sama dengan kata kunci utama', r.variants[0].query === r.query);
  check('variasi memuat bentuk "komunitas"', r.variants.some((v) => v.query === 'komunitas gaming Bandung'));
  check('tiap variasi membawa link siap buka', r.variants.every((v) => v.url === facebookGroupSearchUrl(v.query)));
  check('tidak ada variasi yang kata kuncinya kembar',
    new Set(r.variants.map((v) => v.query)).size === r.variants.length);
}
{
  const tanpaLokasi = buildGroupSearch({ category: 'kuliner' });
  check('lokasi boleh dikosongkan', tanpaLokasi.ok && tanpaLokasi.query === 'kuliner', JSON.stringify(tanpaLokasi));

  const nasional = buildGroupSearch({ category: 'jual beli', location: GROUP_SEARCH_LOCATION_NASIONAL.value });
  check('seluruh Indonesia menghasilkan kata kunci berskala nasional',
    nasional.ok && nasional.query === 'jual beli Indonesia', JSON.stringify(nasional));
  check('variasi nasional ikut terbentuk',
    nasional.variants.some((v) => v.query === 'komunitas jual beli Indonesia'));

  const provinsi = buildGroupSearch({ category: 'otomotif', location: 'Nusa Tenggara Timur' });
  check('nama provinsi dua-tiga kata tetap utuh di kata kunci',
    provinsi.query === 'otomotif Nusa Tenggara Timur', provinsi.query);
  check('spasi pada nama provinsi dikodekan aman di link',
    provinsi.url.includes('Nusa%20Tenggara%20Timur'), provinsi.url);

  const hanyaKataKunci = buildGroupSearch({ keyword: 'reseller hijab' });
  check('kata kunci sendiri tanpa kategori tetap bisa dicari',
    hanyaKataKunci.ok && hanyaKataKunci.query === 'reseller hijab', JSON.stringify(hanyaKataKunci));

  const kosong = buildGroupSearch({});
  check('filter kosong ditolak dengan pesan yang jelas',
    !kosong.ok && /kategori/i.test(kosong.error), JSON.stringify(kosong));
  check('buildGroupSearch tanpa argumen tidak melempar', buildGroupSearch().ok === false);
  check('spasi saja dianggap kosong', buildGroupSearch({ location: '   ' }).ok === false);
}

/* -------------------- 9. Impor grup dari CSV / Excel ---------------------- */
section('Impor CSV / Excel');
{
  const csv = parseCsv('nama grup,kategori,link\nJual Beli Jakarta,Jual Beli,facebook.com/groups/jbj');
  check('CSV berkoma terbaca jadi baris & kolom',
    csv.length === 2 && csv[1][0] === 'Jual Beli Jakarta' && csv[1][2] === 'facebook.com/groups/jbj', JSON.stringify(csv));

  // Excel berbahasa Indonesia menyimpan CSV dengan titik koma
  const titikKoma = parseCsv('nama grup;kategori;link\nGrup A;Fashion;facebook.com/groups/a');
  check('CSV bertitik koma (Excel Indonesia) tetap terbaca',
    titikKoma[1][1] === 'Fashion' && titikKoma[1][2] === 'facebook.com/groups/a', JSON.stringify(titikKoma));

  const berkutip = parseCsv('nama grup,kategori,link\n"Jual Beli, Murah",Umum,facebook.com/groups/x');
  check('koma di dalam tanda kutip tidak memecah kolom',
    berkutip[1][0] === 'Jual Beli, Murah' && berkutip[1][2] === 'facebook.com/groups/x', JSON.stringify(berkutip));

  const kutipDobel = parseCsv('a,b\n"Toko ""Maju"" Jaya",x');
  check('kutip dobel di dalam sel dibaca jadi satu kutip', kutipDobel[1][0] === 'Toko "Maju" Jaya', kutipDobel[1][0]);

  const bom = parseCsv('﻿nama grup,kategori,link\nG,K,facebook.com/groups/b');
  check('BOM dari Excel tidak merusak judul kolom pertama', bom[0][0] === 'nama grup', JSON.stringify(bom[0]));

  check('baris kosong diabaikan', parseCsv('a,b\n\n\nc,d').length === 2);
  check('teks kosong menghasilkan daftar kosong', parseCsv('').length === 0);
  check('parseCsv tanpa argumen tidak melempar', parseCsv().length === 0);

  /* ------- pemetaan baris jadi grup ------- */

  const dgnJudul = mapGroupRows([
    ['nama grup', 'kategori', 'link'],
    ['Jual Beli Jakarta', 'Jual Beli', 'https://facebook.com/groups/jbj'],
  ]);
  check('baris judul dikenali dan tidak ikut jadi grup',
    dgnJudul.ok && dgnJudul.groups.length === 1 && dgnJudul.groups[0].name === 'Jual Beli Jakarta', JSON.stringify(dgnJudul));

  const urutanTertukar = mapGroupRows([
    ['link', 'nama grup', 'kategori'],
    ['https://facebook.com/groups/x', 'Grup X', 'Kuliner'],
  ]);
  check('urutan kolom bebas selama judulnya benar',
    urutanTertukar.ok && urutanTertukar.groups[0].name === 'Grup X' && urutanTertukar.groups[0].category === 'Kuliner',
    JSON.stringify(urutanTertukar));

  const tanpaJudul = mapGroupRows([['Grup Y', 'Otomotif', 'https://facebook.com/groups/y']]);
  check('tanpa baris judul, urutan dianggap nama-kategori-link',
    tanpaJudul.ok && tanpaJudul.groups[0].name === 'Grup Y' && tanpaJudul.groups[0].url.includes('/groups/y'),
    JSON.stringify(tanpaJudul));

  const kategoriKosong = mapGroupRows([
    ['nama grup', 'kategori', 'link'],
    ['Grup Z', '', 'https://facebook.com/groups/z'],
  ]);
  check('kategori boleh kosong', kategoriKosong.ok && kategoriKosong.groups[0].category === '', JSON.stringify(kategoriKosong));

  const linkKosong = mapGroupRows([
    ['nama grup', 'kategori', 'link'],
    ['Grup Tanpa Link', 'Umum', ''],
    ['Grup Benar', 'Umum', 'https://facebook.com/groups/ok'],
  ]);
  check('baris tanpa link dilewati, sisanya tetap diimpor',
    linkKosong.ok && linkKosong.groups.length === 1 && linkKosong.problems.length === 1, JSON.stringify(linkKosong));
  check('nomor baris yang dilaporkan sesuai tampilan Excel',
    /Baris 2/.test(linkKosong.problems[0]), linkKosong.problems[0]);

  const tanpaKolomLink = mapGroupRows([['nama grup', 'kategori'], ['Grup', 'Umum']]);
  check('berkas tanpa kolom link ditolak dengan pesan jelas',
    !tanpaKolomLink.ok && /link/i.test(tanpaKolomLink.error), JSON.stringify(tanpaKolomLink));

  check('berkas kosong ditolak', mapGroupRows([]).ok === false);
  check('mapGroupRows tanpa argumen tidak melempar', mapGroupRows().ok === false);

  // Contoh yang diunduh pengguna harus benar-benar bisa diimpor kembali
  const contoh = mapGroupRows(parseCsv(sampleGroupCsv()));
  check('berkas contoh bisa dibaca balik jadi 3 grup',
    contoh.ok && contoh.groups.length === 3 && contoh.groups.every((g) => g.name && g.url), JSON.stringify(contoh));
}

/* ------------------- 10. Judul & deskripsi siap pakai --------------------- */
section('Judul Tersimpan');
{
  check('judul wajib diisi', validatePreset({ title: '' }).length > 0);
  check('spasi saja dianggap kosong', validatePreset({ title: '   ' }).length > 0);
  check('judul wajar diterima', validatePreset({ title: 'Promo Jumat', description: 'Diskon 50%' }).length === 0);
  check('deskripsi boleh dikosongkan', validatePreset({ title: 'Promo' }).length === 0);
  check('judul terlalu panjang ditolak', validatePreset({ title: 'a'.repeat(141) }).length > 0);
  check('deskripsi terlalu panjang ditolak', validatePreset({ title: 'ok', description: 'a'.repeat(501) }).length > 0);
  check('validatePreset tanpa argumen tidak melempar', validatePreset({}).length > 0);
  check('link boleh dikosongkan', validatePreset({ title: 'Promo' }).length === 0);
  check('link valid diterima', validatePreset({ title: 'Promo', link: 'https://facebook.com/live/123' }).length === 0);
  check('link tanpa protokol ditolak', validatePreset({ title: 'Promo', link: 'facebook.com/live' }).length > 0);
  check('link asal-asalan ditolak', validatePreset({ title: 'Promo', link: 'https://bukanlink' }).length > 0);
}

/* --------------------------- 11. Ketahanan dasar -------------------------- */
section('Ketahanan');
{
  check('buildShareTargets tanpa argumen tidak melempar', (() => {
    try {
      return buildShareTargets().ok === false;
    } catch {
      return false;
    }
  })());
  check('renderTemplate menerima body null', renderTemplate(null, {}) === '');
  check('normalizeGroupUrl menerima undefined', normalizeGroupUrl(undefined).ok === false);
  check('validateSettings menerima undefined', validateSettings(undefined).errors.length === 0);
  check('PLATFORMS punya buildUrl yang bisa dipanggil', PLATFORMS.every((p) => typeof p.buildUrl === 'function'));
}

/* --------------------------------- hasil ---------------------------------- */

console.log(`\n${c.bold}────────────────────────────────${c.reset}`);
console.log(`${c.green}Lulus: ${passed}${c.reset}   ${failed ? c.red : c.dim}Gagal: ${failed}${c.reset}`);
if (failures.length) {
  console.log(`\n${c.red}${c.bold}Daftar kegagalan:${c.reset}`);
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}
process.exit(failed ? 1 : 0);
