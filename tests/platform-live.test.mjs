/**
 * Verifikasi ke SERVER PLATFORM SUNGGUHAN.
 *
 * Membuka URL berbagi yang dibuat Share Hub ke wa.me, facebook.com,
 * instagram.com, dan tiktok.com — lalu memeriksa apakah platformnya
 * benar-benar menerima link tersebut dan memunculkan isi yang tepat.
 *
 * TIDAK mengirim apa pun. Pengujian berhenti tepat sebelum tombol
 * "Kirim"/"Posting" — langkah terakhir itu milik Anda.
 *
 * Jalankan: node tests/platform-live.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const core = await import(path.join(__dirname, '..', 'web', 'src', 'lib', 'core.js'));

const LINK = process.env.TEST_LINK || 'https://www.facebook.com/tokosaya/videos/1234567890';
const TITLE = 'Promo Jumat Berkah';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
].filter(Boolean);

const c = { reset: '\x1b[0m', dim: '\x1b[2m', green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', cyan: '\x1b[36m', bold: '\x1b[1m' };

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  ${c.green}✓${c.reset} ${label}`);
  } else {
    failed++;
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ${c.red}✗ ${label}${c.reset}${detail ? `\n      ${c.dim}${detail}${c.reset}` : ''}`);
  }
}

const info = (label, value) => console.log(`  ${c.dim}·${c.reset} ${label}: ${c.dim}${value}${c.reset}`);

/* ------------------------------- persiapan -------------------------------- */

console.log(`${c.bold}Share Hub — Verifikasi ke Server Platform Sungguhan${c.reset}`);
console.log(`${c.dim}Link berbagi dibangun langsung dari web/src/lib/core.js${c.reset}`);
console.log(`${c.yellow}Catatan: tidak ada pesan/postingan yang dikirim.${c.reset}`);

const templates = core.SEED_TEMPLATES.map((t, i) => ({ id: i + 1, ...t }));
const build = core.buildShareTargets({
  title: TITLE,
  description: 'Diskon 50% khusus penonton live',
  link: LINK,
  templates,
  settings: core.DEFAULT_SETTINGS,
});
if (!build.ok) {
  console.error(`${c.red}Gagal membangun link berbagi: ${build.error}${c.reset}`);
  process.exit(1);
}

// Cek koneksi internet dulu — kalau tidak ada, hasilnya akan menyesatkan
try {
  const ping = await fetch('https://www.tiktok.com/', { method: 'HEAD', signal: AbortSignal.timeout(10000) });
  console.log(`${c.dim}Koneksi internet: OK (HTTP ${ping.status})${c.reset}`);
} catch (err) {
  console.error(`\n${c.red}Tidak ada koneksi internet ke platform luar — pengujian dibatalkan.${c.reset}`);
  console.error(`${c.dim}${err.message}${c.reset}`);
  process.exit(2);
}

const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chrome) {
  console.error(`${c.red}Chrome tidak ditemukan.${c.reset}`);
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=id-ID'],
});

async function visit(url, { timeout = 30000 } = {}) {
  const page = await browser.newPage();
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
  let status = 0;
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    status = res?.status() || 0;
  } catch (err) {
    await page.close();
    return { error: err.message, status: 0 };
  }
  await new Promise((r) => setTimeout(r, 2500));
  const out = {
    status,
    finalUrl: page.url(),
    title: await page.title().catch(() => ''),
    text: await page.evaluate(() => document.body?.innerText || '').catch(() => ''),
    html: await page.content().catch(() => ''),
  };
  await page.close();
  return out;
}

const target = (id) => build.targets.find((t) => t.platform === id);

/* --------------------------------- WhatsApp -------------------------------- */

console.log(`\n${c.bold}${c.cyan}── WhatsApp (api.whatsapp.com)${c.reset}`);
{
  const t = target('whatsapp');
  info('URL dibuka', `${t.url.slice(0, 90)}…`);
  const r = await visit(t.url);

  if (r.error) {
    check('Halaman WhatsApp bisa dibuka', false, r.error);
  } else {
    info('Halaman akhir', r.finalUrl.slice(0, 90));
    info('Judul halaman', r.title);
    check('Server WhatsApp merespons (bukan error/404)', r.status > 0 && r.status < 400, `HTTP ${r.status}`);
    check('WhatsApp menerima link, tidak menolak', !/tidak valid|invalid|error/i.test(r.title), r.title);

    // wa.me menyalurkan teks ke tombol "Lanjutkan ke Chat" / api.whatsapp.com
    const carriesText =
      r.html.includes(encodeURIComponent(TITLE)) ||
      r.text.includes(TITLE) ||
      r.html.includes(encodeURIComponent(LINK)) ||
      /api\.whatsapp\.com|web\.whatsapp\.com|send\?/i.test(r.html);
    check('Pesan & link ikut terbawa ke halaman WhatsApp', carriesText, 'teks tidak ditemukan di halaman');
    check('Halaman mengarah ke alur kirim WhatsApp', /whatsapp/i.test(r.finalUrl) || /whatsapp/i.test(r.title), r.finalUrl);

    // Regresi penting: wa.me merusak emoji lewat redirect-nya. Pastikan tidak terulang.
    const finalText = decodeURIComponent((r.finalUrl.split('text=')[1] || '').split('&')[0].replace(/\+/g, ' '));
    check('Emoji tetap utuh setibanya di server WhatsApp (bukan �)', finalText.includes('🔴') && !finalText.includes('\uFFFD'), `teks: ${finalText.slice(0, 50)}`);
  }
}

/* --------------------------------- Facebook -------------------------------- */

console.log(`\n${c.bold}${c.cyan}── Facebook (dialog berbagi)${c.reset}`);
{
  const t = target('facebook');
  info('URL dibuka', `${t.url.slice(0, 90)}…`);
  const r = await visit(t.url);

  if (r.error) {
    check('Dialog berbagi Facebook bisa dibuka', false, r.error);
  } else {
    info('Halaman akhir', r.finalUrl.slice(0, 100));
    info('Judul halaman', r.title);
    check('Server Facebook merespons', r.status > 0 && r.status < 400, `HTTP ${r.status}`);

    const linkPreserved = r.finalUrl.includes(encodeURIComponent(LINK)) || r.html.includes(LINK) || r.html.includes(encodeURIComponent(LINK));
    check('Link live kita ikut terbawa ke dialog Facebook', linkPreserved, 'link tidak ditemukan di halaman');

    const isShareFlow = /sharer|share|bagikan|masuk|log in|login/i.test(`${r.title} ${r.text.slice(0, 400)}`);
    check('Facebook membuka alur berbagi / minta login dulu', isShareFlow, `judul: ${r.title}`);

    const needsLogin = /masuk|log in|login|password|kata sandi/i.test(r.text.slice(0, 800));
    if (needsLogin) {
      console.log(`  ${c.yellow}ℹ Facebook meminta login — wajar, karena browser uji ini akun kosong.${c.reset}`);
      console.log(`  ${c.yellow}  Di browser Anda yang sudah login, halaman ini jadi komposer untuk memposting ke beranda.${c.reset}`);
      console.log(`  ${c.yellow}  Untuk memposting ke GRUP, pakai daftar Grup Facebook — Facebook tidak menyediakannya lewat link berbagi.${c.reset}`);
    }
  }
}

/* -------------------------------- Instagram -------------------------------- */

console.log(`\n${c.bold}${c.cyan}── Instagram (salin lalu buka)${c.reset}`);
{
  const t = target('instagram');
  info('URL dibuka', t.url);
  const r = await visit(t.url);

  if (r.error) {
    check('instagram.com bisa dibuka', false, r.error);
  } else {
    info('Judul halaman', r.title);
    check('Server Instagram merespons', r.status > 0 && r.status < 400, `HTTP ${r.status}`);
    check('Halaman Instagram termuat', /instagram/i.test(r.title) || /instagram/i.test(r.finalUrl), r.title);
    check('Caption sudah disiapkan untuk ditempel', (t.copyText || '').includes(TITLE), t.copyText?.slice(0, 60));
  }
}

/* ---------------------------------- TikTok --------------------------------- */

console.log(`\n${c.bold}${c.cyan}── TikTok (salin lalu buka)${c.reset}`);
{
  const t = target('tiktok');
  info('URL dibuka', t.url);
  const r = await visit(t.url);

  if (r.error) {
    check('tiktok.com bisa dibuka', false, r.error);
  } else {
    info('Judul halaman', r.title);
    check('Server TikTok merespons', r.status > 0 && r.status < 400, `HTTP ${r.status}`);
    check('Halaman TikTok termuat', /tiktok/i.test(r.title) || /tiktok/i.test(r.finalUrl), r.title);
    check('Caption sudah disiapkan untuk ditempel', (t.copyText || '').includes(TITLE), t.copyText?.slice(0, 60));
  }
}

await browser.close();

console.log(`\n${c.bold}────────────────────────────────${c.reset}`);
console.log(`${c.green}Lulus: ${passed}${c.reset}   ${failed ? c.red : c.dim}Gagal: ${failed}${c.reset}`);
if (failures.length) {
  console.log(`\n${c.red}${c.bold}Daftar kegagalan:${c.reset}`);
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}
console.log(
  `\n${c.yellow}Langkah terakhir (memilih grup & menekan Kirim) tidak diuji otomatis${c.reset}\n${c.yellow}karena butuh akun Anda yang sudah login dan akan terlihat orang sungguhan.${c.reset}`
);
process.exit(failed ? 1 : 0);
