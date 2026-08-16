/**
 * Uji E2E: membuka aplikasi di browser sungguhan dan menekan
 * setiap tombol / membuka setiap halaman satu per satu.
 *
 * Jalankan: npm run build && npm run test:e2e
 *
 * Aplikasi statis: build di web/dist disajikan seperti di Vercel,
 * data hidup di localStorage browser uji (kosong tiap kali dijalankan).
 *
 * window.open dan clipboard diintersep supaya bisa diverifikasi
 * tanpa benar-benar membuka WhatsApp/Facebook/Instagram/TikTok.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const PORT = 4188;
const URL = `http://127.0.0.1:${PORT}`;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const c = { reset: '\x1b[0m', dim: '\x1b[2m', green: '\x1b[32m', red: '\x1b[31m', cyan: '\x1b[36m', bold: '\x1b[1m', yellow: '\x1b[33m' };

let passed = 0;
let failed = 0;
const failures = [];
const pageErrors = [];
let group = '';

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

async function tryCheck(label, fn) {
  try {
    const result = await fn();
    check(label, result === true, typeof result === 'string' ? result : result === false ? '' : `hasil tidak valid: ${JSON.stringify(result)}`);
  } catch (err) {
    check(label, false, err.message);
  }
}

/* ----------------------------- server statis ------------------------------ */
/*
 * Aplikasi ini statis — tidak ada backend. Kita hanya perlu menyajikan
 * hasil build seperti Vercel menyajikannya, lengkap dengan fallback SPA
 * agar rute seperti /grup tetap membuka index.html.
 */

let server;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

async function startServer() {
  const dist = path.join(ROOT, 'web', 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error(`${c.red}Frontend belum di-build. Jalankan: npm run build${c.reset}`);
    process.exit(1);
  }

  server = http.createServer((req, res) => {
    // Catatan: konstanta URL di berkas ini membayangi konstruktor URL global,
    // jadi jangan pakai `new URL(...)` di sini — cukup potong query string.
    const pathname = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
    let file = path.join(dist, pathname);
    // fallback SPA: rute apa pun yang bukan berkas nyata dilayani index.html
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(dist, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {
      /* belum siap */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  console.error('Server statis gagal start.');
  process.exit(1);
}

function stopServer() {
  try {
    server?.close();
  } catch {
    /* noop */
  }
}

/* ------------------------------- helper page ------------------------------- */

const sel = (id) => `[data-testid="${id}"]`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function helpers(page) {
  const h = {
    async visible(testid, timeout = 6000) {
      try {
        await page.waitForSelector(sel(testid), { visible: true, timeout });
        return true;
      } catch {
        return false;
      }
    },
    async click(testid, timeout = 6000) {
      await page.waitForSelector(sel(testid), { visible: true, timeout });
      await page.click(sel(testid));
    },
    /** Pengosongan lewat seleksi + Backspace agar React menerima event input. */
    async type(testid, text, { clear = true } = {}) {
      await page.waitForSelector(sel(testid), { visible: true });
      await page.focus(sel(testid));
      if (clear) {
        await page.$eval(sel(testid), (el) => {
          try {
            el.setSelectionRange(0, el.value.length);
          } catch {
            el.select?.();
          }
        });
        await page.keyboard.press('Backspace');
      }
      if (text) await page.type(sel(testid), text);
      await sleep(60);
    },
    async setSelect(testid, value) {
      await page.waitForSelector(sel(testid), { visible: true });
      await page.select(sel(testid), value);
    },
    text: (testid) => page.$eval(sel(testid), (el) => el.innerText).catch(() => ''),
    value: (testid) => page.$eval(sel(testid), (el) => el.value).catch(() => ''),
    count: (prefix) => page.$$eval(`[data-testid^="${prefix}"]`, (els) => els.length).catch(() => 0),
    exists: async (testid) => (await page.$(sel(testid))) !== null,
    checked: (testid) => page.$eval(sel(testid), (el) => el.getAttribute('aria-checked') === 'true').catch(() => null),
    disabled: (testid) => page.$eval(sel(testid), (el) => el.disabled).catch(() => null),
    bodyText: () => page.evaluate(() => document.body.innerText),

    opened: () => page.evaluate(() => window.__opened || []),
    lastOpened: async () => (await h.opened()).slice(-1)[0] || '',
    copied: () => page.evaluate(() => window.__copied || []),
    lastCopied: async () => (await h.copied()).slice(-1)[0] || '',
    resetSpies: () => page.evaluate(() => {
      window.__opened = [];
      window.__copied = [];
    }),

    async toastMark() {
      return page.$$eval(sel('toast'), (els) => els.reduce((m, e) => Math.max(m, Number(e.dataset.toastId) || 0), 0)).catch(() => 0);
    },
    async toast(mark = 0, timeout = 8000) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const found = await page
          .$$eval(sel('toast'), (els) => els.map((e) => ({ id: Number(e.dataset.toastId) || 0, tone: e.dataset.tone, text: e.innerText })))
          .catch(() => []);
        const fresh = found.filter((t) => t.id > mark).sort((a, b) => b.id - a.id)[0];
        if (fresh) return fresh;
        await sleep(100);
      }
      return null;
    },

    /** Menunggu kondisi terpenuhi, bukan menunggu waktu tetap. */
    async until(fn, { timeout = 8000, interval = 100 } = {}) {
      const deadline = Date.now() + timeout;
      let last;
      while (Date.now() < deadline) {
        try {
          last = await fn();
          if (last === true) return true;
        } catch (err) {
          last = err.message;
        }
        await sleep(interval);
      }
      return typeof last === 'string' ? last : false;
    },
    untilText(regex, timeout = 6000) {
      return h.until(async () => regex.test(await h.bodyText()), { timeout });
    },
    untilCount(prefix, n, timeout = 8000) {
      return h.until(async () => (await h.count(prefix)) === n, { timeout });
    },
  };
  return h;
}

/* --------------------------------- skenario -------------------------------- */

const LINK = 'https://www.facebook.com/tokosaya/videos/1234567890';

async function run(page) {
  const h = helpers(page);

  /* ---------------------------- 1. Muat & navigasi ---------------------------- */
  section('Pemuatan & Navigasi');
  await page.goto(URL, { waitUntil: 'networkidle2' });

  await tryCheck('Aplikasi termuat & halaman Bagikan tampil', () => h.visible('page-share'));
  await tryCheck('Tidak ada pesan gagal konek ke server', async () => !(await h.exists('boot-error')));

  const NAV = [
    ['nav-cari-grup', 'page-find-groups', 'Cari Grup'],
    ['nav-template', 'page-templates', 'Template Pesan'],
    ['nav-riwayat', 'page-history', 'Riwayat'],
    ['nav-pengaturan', 'page-settings', 'Pengaturan'],
    ['nav-bagikan', 'page-share', 'Bagikan'],
  ];
  for (const [navId, pageId, label] of NAV) {
    await tryCheck(`Menu "${label}" membuka halamannya`, async () => {
      await h.click(navId);
      return h.visible(pageId);
    });
  }

  await tryCheck('Tombol ganti tema mengubah mode gelap/terang', async () => {
    const before = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    await h.click('theme-toggle');
    const flipped = await h.until(async () => (await page.evaluate(() => document.documentElement.classList.contains('dark'))) !== before);
    await h.click('theme-toggle');
    await h.until(async () => (await page.evaluate(() => document.documentElement.classList.contains('dark'))) === before);
    return flipped === true;
  });

  /* ------------------------------ 2. Halaman Bagikan --------------------------- */
  section('Halaman Bagikan — isian & validasi');
  await h.click('nav-bagikan');
  await h.visible('page-share');

  await tryCheck('Tanpa link, area bagikan terkunci', () => h.visible('share-locked'));
  await tryCheck('4 platform tersedia untuk dipilih', async () => (await h.count('pick-')) === 4, `${await h.count('pick-')}`);
  await tryCheck('Keempat platform tercentang sesuai pengaturan default', async () => {
    const states = await Promise.all(['whatsapp', 'facebook', 'instagram', 'tiktok'].map((p) => h.checked(`pick-${p}`)));
    return states.every(Boolean) || JSON.stringify(states);
  });

  await tryCheck('Link tidak valid memunculkan pesan validasi', async () => {
    await h.type('input-link', 'facebook.com/live');
    return h.untilText(/http:\/\/ atau https:\/\//i);
  });

  await tryCheck('Tombol "Salin" link nonaktif selama link belum valid', async () => (await h.disabled('copy-link')) === true);

  await tryCheck('Link valid memunculkan tombol berbagi untuk 4 platform', async () => {
    await h.type('input-link', LINK);
    await h.type('input-title', 'Promo Jumat Berkah');
    await h.type('input-description', 'Diskon 50% khusus penonton live');
    return h.untilCount('target-', 4);
  });

  await tryCheck('Caption otomatis berisi judul dan link', async () => {
    const t = await h.text('target-whatsapp');
    return (t.includes('Promo Jumat Berkah') && t.includes(LINK)) || t.slice(0, 120);
  });

  await tryCheck('Tiap platform punya caption yang berbeda', async () => {
    const wa = await h.text('target-whatsapp');
    const ig = await h.text('target-instagram');
    return wa !== ig;
  });

  await tryCheck('Menghapus centang satu platform mengurangi tujuan', async () => {
    await h.click('pick-tiktok');
    return h.untilCount('target-', 3);
  });

  await tryCheck('Menghapus semua centang memunculkan peringatan', async () => {
    for (const p of ['whatsapp', 'facebook', 'instagram']) await h.click(`pick-${p}`);
    return h.visible('no-platform-warning');
  });

  await tryCheck('Mencentang kembali memunculkan tujuan lagi', async () => {
    for (const p of ['whatsapp', 'facebook', 'instagram', 'tiktok']) await h.click(`pick-${p}`);
    return h.untilCount('target-', 4);
  });

  /* --------------------------- 3. Aksi berbagi per platform -------------------- */
  section('Halaman Bagikan — aksi tiap platform');

  await tryCheck('Tombol "Salin" link menyalin link & memberi notifikasi', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('copy-link');
    const t = await h.toast(mark);
    return ((await h.lastCopied()) === LINK && !!t) || `disalin: ${await h.lastCopied()}`;
  });

  await tryCheck('Hanya ADA SATU tombol bagikan (bukan satu per platform)', async () => {
    const perPlatform = await h.count('share-whatsapp');
    const single = await h.exists('share-all');
    return (single && perPlatform === 0) || `tombol tunggal:${single} tombol per-platform:${perPlatform}`;
  });

  await tryCheck('Tombol tunggal menyebut jumlah tujuan', async () => {
    const label = await h.text('share-all');
    return /Bagikan ke Semua \(4\)/i.test(label) || `label: ${label}`;
  });

  await tryCheck('Klik ke-1 membuka WhatsApp dengan caption & emoji utuh', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('share-all');
    await h.toast(mark);
    const url = await h.lastOpened();
    if (!url.startsWith('https://api.whatsapp.com/send?text=')) return `URL: ${url.slice(0, 60)}`;
    const decoded = decodeURIComponent(url.replace('https://api.whatsapp.com/send?text=', ''));
    return (decoded.includes('Promo Jumat Berkah') && decoded.includes(LINK) && decoded.includes('\u{1F534}')) || `caption: ${decoded.slice(0, 80)}`;
  });

  await tryCheck('WhatsApp ditandai "Sudah", tombol berubah jadi "Lanjut → Facebook"', async () => {
    if (!(await h.visible('done-whatsapp'))) return 'penanda "Sudah" tidak muncul';
    return h.until(async () => /Lanjut.*Facebook.*2\/4/i.test(await h.text('share-all')));
  });

  await tryCheck('Klik ke-2 membuka dialog Facebook + caption Facebook disalin', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('share-all');
    await h.toast(mark);
    const url = await h.lastOpened();
    const copied = await h.lastCopied();
    if (url !== `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(LINK)}`) return `URL: ${url}`;
    return copied.includes('Promo Jumat Berkah') || `disalin: ${copied.slice(0, 80)}`;
  });

  await tryCheck('Klik ke-3 membuka Instagram dengan caption KHUSUS Instagram', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('share-all');
    await h.toast(mark);
    const copied = await h.lastCopied();
    if ((await h.lastOpened()) !== 'https://www.instagram.com/') return `URL: ${await h.lastOpened()}`;
    // caption Instagram berbeda dari Facebook — inilah alasan antrean dipakai
    return (copied.includes('Link ada di bio') && copied.includes('Promo Jumat Berkah')) || `disalin: ${copied.slice(0, 90)}`;
  });

  await tryCheck('Klik ke-4 membuka TikTok dengan caption KHUSUS TikTok', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('share-all');
    await h.toast(mark);
    const copied = await h.lastCopied();
    if ((await h.lastOpened()) !== 'https://www.tiktok.com/') return `URL: ${await h.lastOpened()}`;
    return copied.includes('#fyp') || `disalin: ${copied.slice(0, 90)}`;
  });

  await tryCheck('Setelah semua selesai, tombol jadi "Semua Sudah Dibagikan" & nonaktif', async () => {
    const label = await h.text('share-all');
    const off = await h.disabled('share-all');
    return (/Semua Sudah Dibagikan/i.test(label) && off === true) || `label:${label} disabled:${off}`;
  });

  await tryCheck('Penghitung kemajuan menunjukkan 4 dari 4', () => h.untilText(/4 dari 4 tujuan sudah dibagikan/i));

  await tryCheck('Semua titik kemajuan berstatus selesai', async () => {
    const states = await page.$$eval('[data-testid^="dot-"]', (els) => els.map((e) => e.dataset.state));
    return (states.length === 4 && states.every((s) => s === 'done')) || JSON.stringify(states);
  });

  await tryCheck('Tombol "Ulangi dari awal" mengatur ulang antrean', async () => {
    await h.click('restart-queue');
    return h.until(async () => /Bagikan ke Semua \(4\)/i.test(await h.text('share-all')));
  });

  await tryCheck('Tombol salin caption per platform bekerja', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('copy-instagram');
    const t = await h.toast(mark);
    return ((await h.lastCopied()).includes('Promo Jumat Berkah') && !!t) || `disalin: ${(await h.lastCopied()).slice(0, 60)}`;
  });

  await tryCheck('Caption bisa diubah manual dan URL ikut menyesuaikan', async () => {
    await h.click('edit-caption-whatsapp');
    await h.visible('caption-edit-whatsapp');
    await h.type('caption-edit-whatsapp', 'CAPTION KHUSUS UJI COBA');
    const ready = await h.until(async () => {
      const v = await h.value('caption-edit-whatsapp');
      return v === 'CAPTION KHUSUS UJI COBA';
    });
    if (ready !== true) return 'textarea tidak menerima perubahan';
    await sleep(700); // tunggu penyusunan ulang di server
    await h.resetSpies();
    await h.click('share-all'); // antrean sudah di-reset, jadi WhatsApp lagi yang pertama
    const url = decodeURIComponent(await h.lastOpened());
    return url.includes('CAPTION KHUSUS UJI COBA') || `URL: ${url.slice(0, 90)}`;
  });

  await tryCheck('Tombol "Kembalikan ke template" memulihkan caption asli', async () => {
    await h.click('reset-caption-whatsapp');
    // masih dalam mode ubah: nilai ada di textarea, bukan di innerText
    const reverted = await h.until(async () => (await h.value('caption-edit-whatsapp')).includes('Promo Jumat Berkah'));
    if (reverted !== true) return `textarea: ${(await h.value('caption-edit-whatsapp')).slice(0, 80)}`;
    await h.click('edit-caption-whatsapp'); // keluar dari mode ubah
    return h.until(async () => (await h.text('target-whatsapp')).includes('Promo Jumat Berkah'));
  });

  await tryCheck('Tombol "Mulai Baru" mengosongkan form', async () => {
    await h.click('reset-share');
    const cleared = await h.until(async () => (await h.value('input-link')) === '' && (await h.value('input-title')) === '');
    return cleared === true && (await h.visible('share-locked'));
  });

  /* ------------------------------ 4. Riwayat ---------------------------------- */
  section('Halaman Riwayat');
  await h.click('nav-riwayat');
  await h.visible('page-history');

  await tryCheck('Aksi berbagi tadi tercatat di riwayat', () => h.untilText(/Promo Jumat Berkah/));
  await tryCheck('Kartu statistik tampil', async () => (await h.count('stat-')) === 3, `${await h.count('stat-')}`);
  await tryCheck('Keempat platform tercatat pada entri tersebut', async () => {
    // CSS text-transform: capitalize ikut mengubah innerText, jadi bandingkan huruf kecil
    const body = (await h.bodyText()).toLowerCase();
    const missing = ['whatsapp', 'facebook', 'instagram', 'tiktok'].filter((p) => !body.includes(p));
    return missing.length === 0 || `belum tercatat: ${missing.join(', ')}`;
  });

  let rowId;
  await tryCheck('Tombol "Caption" membuka isi caption tersimpan', async () => {
    rowId = await page.$$eval('[data-testid^="history-row-"]', (els) => (els[0] ? els[0].dataset.testid.replace('history-row-', '') : null));
    if (!rowId) return 'baris riwayat tidak ditemukan';
    await h.click(`detail-${rowId}`);
    return h.visible(`detail-panel-${rowId}`);
  });

  await tryCheck('Tombol salin link di riwayat bekerja', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click(`copy-link-${rowId}`);
    const t = await h.toast(mark);
    return ((await h.lastCopied()) === LINK && !!t) || `disalin: ${await h.lastCopied()}`;
  });

  await tryCheck('Tombol "Muat Ulang" riwayat bekerja', async () => {
    await h.click('reload-history');
    return h.visible(`history-row-${rowId}`);
  });

  await tryCheck('Dialog hapus bisa dibatalkan', async () => {
    await h.click(`delete-${rowId}`);
    await h.visible('confirm-cancel');
    await h.click('confirm-cancel');
    await sleep(300);
    return h.exists(`history-row-${rowId}`);
  });

  await tryCheck('Konfirmasi hapus menghapus catatan', async () => {
    await h.click(`delete-${rowId}`);
    await h.visible('confirm-ok');
    const mark = await h.toastMark();
    await h.click('confirm-ok');
    await h.toast(mark);
    return (await h.until(async () => !(await h.exists(`history-row-${rowId}`)))) === true;
  });

  /* --------------------------- 4b. Grup Facebook ------------------------------ */
  section('Halaman Grup Facebook');
  await h.click('nav-grup');
  await h.visible('page-groups');

  await tryCheck('Link yang bukan grup ditolak dengan pesan jelas', async () => {
    await h.type('group-name', 'Salah Link');
    await h.type('group-url', 'https://www.facebook.com/tokosaya');
    const mark = await h.toastMark();
    await h.click('add-group');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'danger' && /groups/i.test(t.text)) || `toast: ${JSON.stringify(t)}`;
  });

  let grpA;
  await tryCheck('Menambah grup pertama berhasil', async () => {
    await h.type('group-name', 'Jual Beli Jakarta');
    await h.type('group-category', 'Fashion');
    await h.type('group-url', 'https://www.facebook.com/groups/jualbelijkt');
    const mark = await h.toastMark();
    await h.click('add-group');
    const t = await h.toast(mark);
    if (!t || t.tone !== 'success') return `toast: ${JSON.stringify(t)}`;
    const appeared = await h.untilText(/Jual Beli Jakarta/);
    grpA = await page.$$eval('[data-testid^="group-"]', (els) => {
      const f = els.find((e) => /^group-\d+$/.test(e.dataset.testid));
      return f ? f.dataset.testid.replace('group-', '') : null;
    });
    return appeared === true && !!grpA;
  });

  await tryCheck('Panduan "Lihat Caranya" bisa dibuka', async () => {
    await h.click('toggle-how');
    return h.visible('how-panel');
  });

  await tryCheck('Link berbagi pendek dari HP (/share/g/) diterima', async () => {
    await h.type('group-name', 'Grup Dari Tombol Bagikan');
    await h.type('group-category', 'Fashion');
    await h.type('group-url', 'https://www.facebook.com/share/g/1A2b3C4d5E/');
    const mark = await h.toastMark();
    await h.click('add-group');
    const t = await h.toast(mark);
    if (!t || t.tone !== 'success') return `toast: ${JSON.stringify(t)}`;
    return h.untilText(/share\/g\/1A2b3C4d5E/);
  });

  await tryCheck('Link berbagi POSTINGAN ditolak dengan pesan yang menjelaskan', async () => {
    await h.type('group-name', 'Salah Jenis');
    await h.type('group-url', 'https://www.facebook.com/share/p/AbC123/');
    const mark = await h.toastMark();
    await h.click('add-group');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'danger' && /postingan/i.test(t.text)) || `toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('ID grup polos otomatis jadi URL lengkap', async () => {
    await h.type('group-name', 'Grup Pakai ID');
    await h.type('group-category', 'Elektronik');
    await h.type('group-url', '987654321');
    const mark = await h.toastMark();
    await h.click('add-group');
    await h.toast(mark);
    return h.untilText(/facebook\.com\/groups\/987654321/);
  });

  await tryCheck('Grup dengan link sama ditolak (tidak dobel)', async () => {
    await h.type('group-name', 'Duplikat');
    await h.type('group-url', 'facebook.com/groups/jualbelijkt');
    const mark = await h.toastMark();
    await h.click('add-group');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'danger' && /sudah ada/i.test(t.text)) || `toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('Grup dikelompokkan per kategori', async () => {
    const body = await h.bodyText();
    return (body.includes('Fashion') && body.includes('Elektronik')) || body.slice(0, 200);
  });

  await tryCheck('Tombol "Ubah" menyimpan perubahan nama grup', async () => {
    await h.click(`edit-group-${grpA}`);
    if (!(await h.visible('edit-group-name'))) return 'dialog ubah tidak terbuka';
    await h.type('edit-group-name', 'Jual Beli Jakarta Pusat');
    const mark = await h.toastMark();
    await h.click('save-group');
    const t = await h.toast(mark);
    if (!t) return 'tidak ada notifikasi setelah simpan';
    if (t.tone !== 'success') return `notifikasi galat: ${t.text}`;
    // pastikan dialog tertutup, kalau tidak, klik berikutnya akan terhalang overlay
    const closed = await h.until(async () => !(await h.exists('edit-group-name')));
    if (closed !== true) return 'dialog ubah tidak menutup setelah simpan';
    return h.untilText(/Jual Beli Jakarta Pusat/);
  });

  await tryCheck('Tombol "Unduh CSV" menyebut jumlah grup yang benar', async () => {
    const onScreen = await page.$$eval('[data-testid^="group-"]', (els) => els.filter((e) => /^group-\d+$/.test(e.dataset.testid)).length);
    const mark = await h.toastMark();
    await h.click('export-groups');
    const t = await h.toast(mark);
    const jumlah = Number((t?.text || '').match(/(\d+) grup diunduh/i)?.[1]);
    return jumlah === onScreen || `di layar ${onScreen}, di notifikasi ${jumlah} — toast: ${t?.text}`;
  });

  /*
   * Impor sekarang lewat berkas, bukan tempel teks. Berkas uji ditulis ke
   * folder sementara lalu disodorkan ke <input type="file"> seperti pengguna
   * memilihnya dari komputernya sendiri.
   */
  await tryCheck('Impor CSV menambah grup baru & melewati yang sudah ada', async () => {
    const csvPath = path.join(os.tmpdir(), 'sharehub-uji-impor.csv');
    fs.writeFileSync(
      csvPath,
      [
        'nama grup,kategori,link',
        'Grup Impor Baru,Elektronik,https://www.facebook.com/groups/imporbaru',
        'Sudah Ada,Fashion,https://www.facebook.com/groups/jualbelijkt',
      ].join('\n')
    );

    await h.click('open-import');
    const input = await page.$('[data-testid="import-file"]');
    if (!input) return 'kolom pilih berkas tidak ditemukan';
    await input.uploadFile(csvPath);

    // Isi berkas ditampilkan dulu sebelum benar-benar diimpor
    if (!(await h.visible('import-preview'))) return 'pratinjau isi berkas tidak muncul';

    const mark = await h.toastMark();
    await h.click('run-import');
    const t = await h.toast(mark);
    fs.rmSync(csvPath, { force: true });
    return (!!t && /1 grup ditambahkan, 1 dilewati/i.test(t.text)) || `toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('Berkas selain CSV/Excel ditolak dengan pesan yang jelas', async () => {
    const badPath = path.join(os.tmpdir(), 'sharehub-uji-salah.json');
    fs.writeFileSync(badPath, '[]');
    await h.click('open-import');
    const input = await page.$('[data-testid="import-file"]');
    if (!input) return 'kolom pilih berkas tidak ditemukan';
    const mark = await h.toastMark();
    await input.uploadFile(badPath);
    const t = await h.toast(mark);
    fs.rmSync(badPath, { force: true });
    const ok = !!t && t.tone !== 'success' && /\.csv|excel/i.test(t.text);
    // Tutup dialognya, kalau tidak pengujian berikutnya terhalang lapisan gelap
    await h.click('cancel-import').catch(() => {});
    return ok || `toast: ${JSON.stringify(t)}`;
  });

  /* ------------------- 4c. Antrean berbagi termasuk grup ---------------------- */
  section('Bagikan — antrean termasuk Grup Facebook');
  const groupTotal = await page.$$eval('[data-testid^="group-"]', (els) => els.filter((e) => /^group-\d+$/.test(e.dataset.testid)).length);
  const expectedSteps = 3 + 1 + groupTotal; // WhatsApp/Instagram/TikTok + beranda FB + tiap grup
  console.log(`  ${c.dim}· grup tersimpan: ${groupTotal} → total tujuan diharapkan: ${expectedSteps}${c.reset}`);
  await h.click('nav-bagikan');
  await h.visible('page-share');

  await tryCheck('Panel grup muncul saat Facebook dicentang', async () => {
    await h.type('input-link', LINK);
    await h.type('input-title', 'Promo Grup');
    return h.visible('fb-groups-panel');
  });

  await tryCheck(`Antrean mekar jadi ${'${expectedSteps}'} tujuan (3 platform + beranda FB + ${'${groupTotal}'} grup)`.replace('${expectedSteps}', expectedSteps).replace('${groupTotal}', groupTotal), () =>
    h.untilCount('target-', expectedSteps)
  );

  await tryCheck('Facebook dipecah jadi "Beranda" lalu tiap grup', async () => {
    const labels = await page.$$eval('[data-testid^="target-"]', (els) => els.map((e) => e.innerText.split('\n')[0]));
    const hasFeed = labels.some((l) => /Facebook · Beranda/.test(l));
    const groupCount = labels.filter((l) => /^Grup ·/.test(l)).length;
    return (hasFeed && groupCount === groupTotal) || JSON.stringify(labels);
  });

  await tryCheck('Filter kategori mengurangi jumlah tujuan', async () => {
    const before = await h.count('target-');
    await h.click('cat-Elektronik');
    const reduced = await h.until(async () => (await h.count('target-')) < before);
    await h.click('cat-Elektronik');
    await h.untilCount('target-', before);
    return reduced === true;
  });

  await tryCheck('Toggle "Sertakan grup" dimatikan mengembalikan 4 tujuan', async () => {
    await h.click('toggle-groups');
    const back = await h.untilCount('target-', 4);
    await h.click('toggle-groups');
    await h.untilCount('target-', expectedSteps);
    return back === true;
  });

  await tryCheck('Tombol tunggal menyebut total tujuan yang benar', async () => {
    const label = await h.text('share-all');
    return label.includes(`(${expectedSteps})`) || `label: ${label}`;
  });

  await tryCheck('Klik ke-1 & ke-2: WhatsApp lalu beranda Facebook', async () => {
    await h.resetSpies();
    await h.click('share-all');
    const first = await h.lastOpened();
    if (!first.startsWith('https://api.whatsapp.com/send')) return `pertama: ${first.slice(0, 50)}`;
    await h.until(async () => /Lanjut/i.test(await h.text('share-all')));
    await h.click('share-all');
    const second = await h.lastOpened();
    return second.startsWith('https://www.facebook.com/sharer/') || `kedua: ${second.slice(0, 60)}`;
  });

  await tryCheck('Klik berikutnya membuka GRUP Facebook dengan caption tersalin', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('share-all');
    const t = await h.toast(mark);
    const url = await h.lastOpened();
    const copied = await h.lastCopied();
    if (!/^https:\/\/www\.facebook\.com\/groups\//.test(url)) return `URL: ${url}`;
    if (!copied.includes('Promo Grup')) return `disalin: ${copied.slice(0, 60)}`;
    return (!!t && /Grup/i.test(t.text)) || `toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('Semua grup tersisa bisa dilanjutkan sampai tuntas', async () => {
    for (let i = 0; i < expectedSteps; i++) {
      if (await h.disabled('share-all')) break;
      await h.click('share-all');
      await sleep(250);
    }
    const label = await h.text('share-all');
    return /Semua Sudah Dibagikan/i.test(label) || `label: ${label}`;
  });

  await tryCheck('Bilah kemajuan menunjukkan semua tujuan selesai', () =>
    h.untilText(new RegExp(`${expectedSteps} dari ${expectedSteps} tujuan sudah dibagikan`, 'i'))
  );

  await tryCheck('Riwayat mencatat Facebook sekali walau banyak grup', async () => {
    await h.click('nav-riwayat');
    await h.visible('page-history');
    const body = (await h.bodyText()).toLowerCase();
    return body.includes('facebook') || body.slice(0, 200);
  });

  // Bersihkan grup supaya pengujian berikutnya kembali ke kondisi 4 platform
  await tryCheck('Mengosongkan daftar grup berfungsi', async () => {
    await h.click('nav-grup');
    await h.visible('page-groups');
    await h.click('clear-groups');
    await h.visible('confirm-ok');
    const mark = await h.toastMark();
    await h.click('confirm-ok');
    await h.toast(mark);
    return h.untilText(/Belum ada grup tersimpan/i);
  });

  /* --------------------------- 4b. Cari Grup Facebook ------------------------- */
  section('Halaman Cari Grup');
  await h.click('nav-cari-grup');
  await h.visible('page-find-groups');

  await tryCheck('Tanpa filter, tombol cari belum muncul', async () => !(await h.exists('search-ready')));

  await tryCheck('Memilih kategori memunculkan kata kunci pencarian', async () => {
    await h.click('kategori-gaming');
    if ((await h.checked('kategori-gaming')) !== true) return 'kategori tidak tercentang';
    if (!(await h.visible('search-ready'))) return 'panel pencarian tidak muncul';
    const q = await h.text('search-query');
    return q.trim() === 'gaming' || `kata kunci: ${q}`;
  });

  await tryCheck('Filter lokasi ikut masuk ke kata kunci', async () => {
    await h.click('lokasi-Bandung');
    if ((await h.checked('lokasi-Bandung')) !== true) return 'lokasi tidak tercentang';
    return (await h.until(async () => (await h.text('search-query')).trim() === 'gaming Bandung')) === true
      || `kata kunci: ${await h.text('search-query')}`;
  });

  await tryCheck('Pilihan "Seluruh Indonesia" mengganti lokasi kota', async () => {
    await h.click('lokasi-nasional');
    if ((await h.checked('lokasi-nasional')) !== true) return 'pilihan nasional tidak tercentang';
    if ((await h.checked('lokasi-Bandung')) !== false) return 'kota masih ikut tercentang';
    const ok = await h.until(async () => (await h.text('search-query')).trim() === 'gaming Indonesia');
    if (ok !== true) return `kata kunci: ${await h.text('search-query')}`;
    // kembali ke Bandung untuk pemeriksaan berikutnya
    await h.click('lokasi-Bandung');
    return (await h.until(async () => (await h.checked('lokasi-nasional')) === false)) === true;
  });

  await tryCheck('Kata kunci tambahan disisipkan sebelum lokasi', async () => {
    await h.type('input-keyword', 'mobile legends');
    return (await h.until(async () => (await h.text('search-query')).trim() === 'gaming mobile legends Bandung')) === true
      || `kata kunci: ${await h.text('search-query')}`;
  });

  await tryCheck('Lokasi bisa diketik sendiri di luar daftar cepat', async () => {
    await h.type('input-location', 'Sidoarjo');
    const ok = await h.until(async () => (await h.text('search-query')).trim() === 'gaming mobile legends Sidoarjo');
    if (ok !== true) return `kata kunci: ${await h.text('search-query')}`;
    // kembali ke Bandung untuk pemeriksaan berikutnya
    await h.click('lokasi-Bandung');
    return (await h.until(async () => (await h.text('search-query')).trim() === 'gaming mobile legends Bandung')) === true;
  });

  /** URL di berkas ini adalah alamat server uji, bukan konstruktor bawaan. */
  const queryOf = (url) => {
    try {
      return new globalThis.URL(url).searchParams.get('q');
    } catch {
      return null;
    }
  };

  await tryCheck('Tombol cari membuka pencarian GRUP di Facebook', async () => {
    await h.resetSpies();
    const mark = await h.toastMark();
    await h.click('run-search');
    const t = await h.toast(mark);
    const url = await h.lastOpened();
    if (!url.startsWith('https://www.facebook.com/search/groups/?q=')) return `url: ${url}`;
    return (queryOf(url) === 'gaming mobile legends Bandung' && !!t) || `q: ${queryOf(url)} toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('Variasi kata kunci bisa dibuka sebagai pencarian lain', async () => {
    await h.click('toggle-variants');
    if (!(await h.visible('variants-panel'))) return 'panel variasi tidak muncul';
    await h.resetSpies();
    await h.click('open-variant-komunitas');
    const url = await h.lastOpened();
    return queryOf(url) === 'komunitas gaming mobile legends Bandung' || `url: ${url}`;
  });

  await tryCheck('Link pencarian bisa disalin', async () => {
    await h.click('copy-search-url');
    const copied = await h.lastCopied();
    return copied.includes('/search/groups/?q=') || `disalin: ${copied}`;
  });

  await tryCheck('Grup temuan bisa langsung disimpan dengan kategori terpilih', async () => {
    await h.type('save-group-name', 'Gaming Bandung Sejati');
    await h.type('save-group-url', 'https://www.facebook.com/groups/gamingbdg');
    const mark = await h.toastMark();
    await h.click('save-found-group');
    const t = await h.toast(mark);
    if (!t || t.tone !== 'success') return `toast: ${JSON.stringify(t)}`;
    return /kategori Gaming/i.test(t.text) || `toast: ${t.text}`;
  });

  await tryCheck('Link grup yang salah ditolak saat menyimpan', async () => {
    await h.type('save-group-name', 'Grup Ngawur');
    await h.type('save-group-url', 'https://www.facebook.com/share/p/abc123/');
    await h.click('save-found-group');
    return h.untilText(/bukan grup/i);
  });

  await tryCheck('Pencarian tercatat di riwayat & bisa diulang', async () => {
    if (!(await h.visible('search-history'))) return 'riwayat tidak muncul';
    await h.resetSpies();
    const first = await page.$$eval('[data-testid^="history-"]', (els) => els[0]?.dataset.testid || '');
    if (!first) return 'tidak ada entri riwayat';
    await h.click(first);
    const url = await h.lastOpened();
    return url.includes('/search/groups/?q=') || `url: ${url}`;
  });

  await tryCheck('Tombol kosongkan filter mengembalikan halaman ke awal', async () => {
    await h.click('reset-filter');
    if ((await h.checked('kategori-gaming')) !== false) return 'kategori masih tercentang';
    if ((await h.value('input-location')) !== '') return 'lokasi belum kosong';
    return (await h.until(async () => !(await h.exists('search-ready')))) === true || 'panel pencarian masih tampil';
  });

  await tryCheck('Riwayat pencarian bisa dikosongkan', async () => {
    await h.click('clear-search-history');
    return (await h.until(async () => !(await h.exists('search-history')))) === true;
  });

  await tryCheck('Grup yang disimpan benar-benar masuk daftar Grup Facebook', async () => {
    await h.click('nav-grup');
    await h.visible('page-groups');
    const body = await h.bodyText();
    return (/Gaming Bandung Sejati/.test(body) && /Gaming/.test(body)) || body.slice(0, 200);
  });

  // Bersihkan lagi supaya bagian berikutnya kembali ke kondisi tanpa grup
  await tryCheck('Grup hasil pencarian bisa dihapus kembali', async () => {
    await h.click('nav-grup');
    await h.visible('page-groups');
    await h.click('clear-groups');
    await h.visible('confirm-ok');
    const mark = await h.toastMark();
    await h.click('confirm-ok');
    await h.toast(mark);
    return h.untilText(/Belum ada grup tersimpan/i);
  });

  /* ------------------------------ 5. Template --------------------------------- */
  section('Halaman Template Pesan');
  await h.click('nav-template');
  await h.visible('page-templates');

  await tryCheck('Daftar template bawaan tampil', async () => (await h.count('template-')) >= 5, `${await h.count('template-')}`);

  await tryCheck('Filter platform mempersempit daftar', async () => {
    await h.setSelect('template-filter', 'whatsapp');
    const narrowed = await h.until(async () => {
      const n = await h.count('template-');
      return n >= 1 && n < 5;
    });
    await h.setSelect('template-filter', 'all-view');
    await h.until(async () => (await h.count('template-')) >= 5);
    return narrowed === true;
  });

  await tryCheck('Tombol "Template Baru" membuka editor', async () => {
    await h.click('new-template');
    return h.visible('template-name');
  });

  await tryCheck('Simpan dengan form kosong menampilkan validasi', async () => {
    await h.click('save-template');
    return h.untilText(/wajib diisi/i);
  });

  await tryCheck('Tombol isian otomatis menyisipkan [Judul] & [Link]', async () => {
    await h.type('template-name', 'Template Uji E2E');
    await h.type('template-body', 'Halo semua! ');
    await h.click('var-title');
    const first = await h.until(async () => (await h.value('template-body')).includes('[Judul]'));
    if (first !== true) return `[Judul] gagal: ${await h.value('template-body')}`;
    await h.click('var-link');
    const second = await h.until(async () => (await h.value('template-body')).includes('[Link]'));
    return second === true || `[Link] gagal: ${await h.value('template-body')}`;
  });

  await tryCheck('Pratinjau menampilkan hasil dengan variabel tergantikan', async () =>
    h.until(async () => {
      const p = await h.text('template-preview');
      return p.length > 0 && !p.includes('[Judul]') && !p.includes('{{title}}');
    })
  );

  let tplId;
  await tryCheck('Menyimpan template baru berhasil', async () => {
    const mark = await h.toastMark();
    await h.click('save-template');
    const t = await h.toast(mark);
    if (!t || t.tone !== 'success') return `toast: ${JSON.stringify(t)}`;
    const appeared = await h.untilText(/Template Uji E2E/);
    tplId = await page.$$eval('[data-testid^="template-"]', (els) => {
      const f = els.find((e) => e.innerText.includes('Template Uji E2E'));
      return f ? f.dataset.testid.replace('template-', '') : null;
    });
    return appeared === true && !!tplId;
  });

  await tryCheck('Tombol "Ubah" membuka editor terisi data lama', async () => {
    await h.click(`edit-template-${tplId}`);
    return h.until(async () => (await h.value('template-name')) === 'Template Uji E2E');
  });

  await tryCheck('Menyimpan perubahan template berhasil', async () => {
    await h.type('template-name', 'Template Uji E2E (diubah)');
    const mark = await h.toastMark();
    await h.click('save-template');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'success' && (await h.untilText(/Template Uji E2E \(diubah\)/))) === true;
  });

  await tryCheck('Konfirmasi hapus menghapus template', async () => {
    await h.click(`delete-template-${tplId}`);
    await h.visible('confirm-ok');
    const mark = await h.toastMark();
    await h.click('confirm-ok');
    await h.toast(mark);
    return (await h.until(async () => !/Template Uji E2E/.test(await h.bodyText()))) === true;
  });

  /* ------------------------------ 6. Pengaturan -------------------------------- */
  section('Halaman Pengaturan');
  await h.click('nav-pengaturan');
  await h.visible('page-settings');

  await tryCheck('Tombol simpan nonaktif saat belum ada perubahan', async () => (await h.disabled('save-settings')) === true);

  await tryCheck('Mengubah nama brand mengaktifkan tombol simpan', async () => {
    await h.type('set-brand', 'Toko Bunda');
    return h.until(async () => (await h.disabled('save-settings')) === false);
  });

  await tryCheck('Nama brand kosong ditolak dengan pesan validasi', async () => {
    await h.type('set-brand', '');
    await h.click('save-settings');
    const shown = await h.untilText(/tidak boleh kosong/i, 4000);
    await h.type('set-brand', 'Toko Bunda');
    return shown === true;
  });

  await tryCheck('Menyimpan pengaturan mengganti nama di sidebar', async () => {
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'success' && (await h.untilText(/Toko Bunda/))) === true;
  });

  await tryCheck('Menghapus semua platform default ditolak', async () => {
    for (const p of ['whatsapp', 'facebook', 'instagram', 'tiktok']) {
      if (await h.checked(`default-${p}`)) await h.click(`default-${p}`);
    }
    await h.click('save-settings');
    return h.untilText(/minimal satu platform/i, 4000);
  });

  await tryCheck('Platform default bisa disimpan sebagian', async () => {
    for (const p of ['whatsapp', 'facebook']) await h.click(`default-${p}`);
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    return (!!t && t.tone === 'success') || `toast: ${JSON.stringify(t)}`;
  });

  await tryCheck('Halaman Bagikan mengikuti platform default yang baru', async () => {
    await h.click('nav-bagikan');
    await h.visible('page-share');
    await page.reload({ waitUntil: 'networkidle2' });
    await h.visible('page-share');
    const states = await Promise.all(['whatsapp', 'facebook', 'instagram', 'tiktok'].map((p) => h.checked(`pick-${p}`)));
    return (states[0] && states[1] && !states[2] && !states[3]) || JSON.stringify(states);
  });

  await tryCheck('Mengembalikan keempat platform default', async () => {
    await h.click('nav-pengaturan');
    await h.visible('page-settings');
    for (const p of ['instagram', 'tiktok']) await h.click(`default-${p}`);
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    return !!t && t.tone === 'success';
  });

  await tryCheck('Mode "semua sekaligus" bisa dipilih & disimpan', async () => {
    await h.setSelect('set-sharemode', 'all');
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    return !!t && t.tone === 'success';
  });

  await tryCheck('Mode "semua sekaligus": satu klik membuka SEMUA tab sekaligus', async () => {
    await h.click('nav-bagikan');
    await page.reload({ waitUntil: 'networkidle2' });
    await h.visible('page-share');
    await h.type('input-link', 'https://contoh.com/live/serentak');
    await h.type('input-title', 'Uji Serentak');
    const ready = await h.untilCount('target-', 4);
    if (ready !== true) return `tujuan: ${await h.count('target-')}`;
    await h.resetSpies();
    await h.click('share-all');
    await sleep(600);
    const opened = await h.opened();
    return opened.length === 4 || `tab terbuka: ${opened.length} → ${JSON.stringify(opened.map((u) => u.slice(0, 30)))}`;
  });

  await tryCheck('Kembalikan mode ke "satu per satu"', async () => {
    await h.click('nav-pengaturan');
    await h.visible('page-settings');
    await h.setSelect('set-sharemode', 'queue');
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    return !!t && t.tone === 'success';
  });

  await tryCheck('Toggle "Salin caption otomatis" bisa diubah & disimpan', async () => {
    await h.click('set-copy');
    const mark = await h.toastMark();
    await h.click('save-settings');
    const t = await h.toast(mark);
    if (!t || t.tone !== 'success') return `toast: ${JSON.stringify(t)}`;
    await h.click('set-copy');
    await h.click('save-settings');
    return true;
  });

  await tryCheck('Tombol "Batalkan" mengembalikan nilai tersimpan', async () => {
    await h.type('set-brand', 'Diubah Tapi Dibatalkan');
    await h.click('reset-settings');
    return h.until(async () => (await h.value('set-brand')) === 'Toko Bunda');
  });

  await tryCheck('Panduan cara kerja tiap platform tampil', async () => (await h.count('info-')) === 4, `${await h.count('info-')}`);

  await tryCheck('Ganti tema dari halaman Pengaturan berfungsi', async () => {
    const before = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    await h.setSelect('set-theme', before ? 'light' : 'dark');
    const flipped = await h.until(async () => (await page.evaluate(() => document.documentElement.classList.contains('dark'))) !== before);
    await h.setSelect('set-theme', before ? 'dark' : 'light');
    return flipped === true;
  });

  /* --------------------------- 7. Responsif & konsol --------------------------- */
  section('Responsif & Kebersihan Konsol');
  await tryCheck('Tampilan mobile: tombol menu membuka sidebar', async () => {
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await h.visible('page-share');
    const before = await page.$eval(sel('nav-riwayat'), (el) => el.getBoundingClientRect().left >= 0).catch(() => false);
    await h.click('sidebar-toggle');
    await sleep(400);
    const after = await page.$eval(sel('nav-riwayat'), (el) => el.getBoundingClientRect().left >= 0).catch(() => false);
    await page.setViewport({ width: 1440, height: 900 });
    return (!before && after) || `sebelum:${before} sesudah:${after}`;
  });

  await tryCheck('Alur lengkap tetap jalan di layar mobile', async () => {
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await h.visible('page-share');
    await h.type('input-link', 'https://contoh.com/live/mobile');
    await h.type('input-title', 'Uji Mobile');
    const ok = await h.untilCount('target-', 4);
    if (ok !== true) return `tujuan: ${await h.count('target-')}`;
    await h.resetSpies();
    await h.click('share-all');
    const url = decodeURIComponent(await h.lastOpened());
    await page.setViewport({ width: 1440, height: 900 });
    return url.includes('Uji Mobile') || `URL: ${url.slice(0, 80)}`;
  });

  await tryCheck('Semua sasaran sentuh di HP minimal 36px', async () => {
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const tooSmall = [];
    for (const route of ['/', '/grup', '/template', '/riwayat', '/pengaturan']) {
      await page.goto(`${URL}${route}`, { waitUntil: 'networkidle2' });
      await sleep(500);
      if (route === '/') {
        await h.type('input-link', LINK);
        await h.type('input-title', 'Uji Sentuh');
        await h.untilCount('target-', 4);
      }
      const bad = await page.evaluate(
        () =>
          [...document.querySelectorAll('button, a[href]')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && (r.height < 36 || r.width < 36);
            })
            .map((e) => {
              const r = e.getBoundingClientRect();
              return `${Math.round(r.width)}x${Math.round(r.height)} "${(e.innerText || e.ariaLabel || '').trim().slice(0, 22)}"`;
            })
      );
      bad.forEach((b) => tooSmall.push(`${route} ${b}`));
    }
    await page.setViewport({ width: 1440, height: 900 });
    return tooSmall.length === 0 || `terlalu kecil: ${tooSmall.slice(0, 5).join(' | ')}`;
  });

  await tryCheck('Tidak ada teks yang bertumpuk dengan tombol di layar HP', async () => {
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const clashes = [];
    for (const route of ['/', '/grup', '/template', '/riwayat', '/pengaturan']) {
      await page.goto(`${URL}${route}`, { waitUntil: 'networkidle2' });
      await sleep(500);
      if (route === '/') {
        await h.type('input-link', LINK);
        await h.type('input-title', 'Judul Panjang Untuk Menguji Tata Letak');
        await h.untilCount('target-', 4);
      }
      const bad = await page.evaluate(() => {
        const out = [];
        const buttons = [...document.querySelectorAll('button, a[href]')];
        const texts = [...document.querySelectorAll('span, p, pre, code, h2, h3')].filter(
          (e) => e.children.length === 0 && e.innerText && e.innerText.trim()
        );
        for (const t of texts) {
          const R = t.getBoundingClientRect();
          if (!R.width || !R.height) continue;
          for (const btn of buttons) {
            if (btn.contains(t)) continue;
            const B = btn.getBoundingClientRect();
            if (!B.width || !B.height) continue;
            const ox = Math.min(R.right, B.right) - Math.max(R.left, B.left);
            const oy = Math.min(R.bottom, B.bottom) - Math.max(R.top, B.top);
            if (ox > 1 && oy > 1) {
              out.push(`"${t.innerText.trim().slice(0, 20)}" × "${(btn.innerText || 'ikon').trim().slice(0, 14)}"`);
              break;
            }
          }
        }
        return [...new Set(out)];
      });
      bad.forEach((x) => clashes.push(`${route} ${x}`));
    }
    await page.setViewport({ width: 1440, height: 900 });
    return clashes.length === 0 || `bertumpuk: ${clashes.slice(0, 4).join(' | ')}`;
  });

  await tryCheck('Tidak ada teks jargon {{...}} yang terlihat pengguna', async () => {
    const found = [];
    for (const route of ['/', '/grup', '/template', '/riwayat', '/pengaturan']) {
      await page.goto(`${URL}${route}`, { waitUntil: 'networkidle2' });
      await sleep(400);
      const text = await h.bodyText();
      const m = text.match(/\{\{\s*\w+\s*\}\}/g);
      if (m) found.push(`${route}: ${[...new Set(m)].join(', ')}`);
    }
    return found.length === 0 || `masih ada: ${found.join(' | ')}`;
  });

  await tryCheck('Tidak ada halaman yang menyebabkan error JavaScript', () =>
    pageErrors.length === 0 || [...new Set(pageErrors)].slice(0, 3).join(' | ')
  );
}

/* ---------------------------------- main ----------------------------------- */

console.log(`${c.bold}Share Hub — Uji E2E Antarmuka (browser sungguhan)${c.reset}`);

const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chrome) {
  console.error(`${c.red}Chrome tidak ditemukan. Set CHROME_PATH ke lokasi browser Anda.${c.reset}`);
  process.exit(1);
}
console.log(`${c.dim}Browser: ${chrome}${c.reset}`);
console.log(`${c.dim}Menyajikan build statis di ${URL}${c.reset}`);

await startServer();

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1440,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

// Intersep window.open & clipboard: tetap merekam, tanpa benar-benar membuka aplikasi luar
await page.evaluateOnNewDocument(() => {
  window.__opened = [];
  window.__copied = [];
  window.open = (url) => {
    window.__opened.push(String(url));
    return null;
  };
  const origExec = document.execCommand?.bind(document);
  document.execCommand = (cmd, ...rest) => {
    if (cmd === 'copy') {
      const el = document.activeElement;
      if (el && 'value' in el) window.__copied.push(el.value);
      return true;
    }
    return origExec ? origExec(cmd, ...rest) : false;
  };
  if (navigator.clipboard?.writeText) {
    const orig = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (t) => {
      window.__copied.push(String(t));
      return orig(t).catch(() => {});
    };
  }
});

page.on('pageerror', (err) => pageErrors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') {
    const text = msg.text();
    if (!/Failed to load resource|net::ERR/.test(text)) pageErrors.push(`console.error: ${text}`);
  }
});

try {
  await browser.defaultBrowserContext().overridePermissions(URL, ['clipboard-read', 'clipboard-write']);
} catch {
  /* opsional */
}

try {
  await run(page);
} catch (err) {
  failed++;
  failures.push(`Suite berhenti: ${err.stack}`);
  console.error(`\n${c.red}Error tak tertangani:${c.reset}`, err);
}

await browser.close();
stopServer();

console.log(`\n${c.bold}────────────────────────────────${c.reset}`);
console.log(`${c.green}Lulus: ${passed}${c.reset}   ${failed ? c.red : c.dim}Gagal: ${failed}${c.reset}`);
if (pageErrors.length) {
  console.log(`\n${c.yellow}Error konsol browser (${pageErrors.length}):${c.reset}`);
  [...new Set(pageErrors)].slice(0, 10).forEach((e) => console.log(`  · ${e}`));
}
if (failures.length) {
  console.log(`\n${c.red}${c.bold}Daftar kegagalan:${c.reset}`);
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}
process.exit(failed ? 1 : 0);
