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

/* --------------------------- 8. Ketahanan dasar --------------------------- */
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
