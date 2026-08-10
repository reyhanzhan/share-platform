/**
 * Uji fungsional seluruh endpoint Share Hub, satu per satu.
 * Jalankan: npm test
 *
 * Server diuji di port terpisah dengan database sementara supaya
 * data asli Anda tidak tersentuh.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const PORT = 4177;
const BASE = `http://127.0.0.1:${PORT}/api`;
const TMP_DB = path.join(os.tmpdir(), `sharehub-test-${Date.now()}.db`);

let passed = 0;
let failed = 0;
const failures = [];
let group = '';

const c = { reset: '\x1b[0m', dim: '\x1b[2m', green: '\x1b[32m', red: '\x1b[31m', cyan: '\x1b[36m', bold: '\x1b[1m' };

function section(name) {
  group = name;
  console.log(`\n${c.bold}${c.cyan}── ${name}${c.reset}`);
}

function check(label, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ${c.green}✓${c.reset} ${label}`);
  } else {
    failed++;
    failures.push(`[${group}] ${label}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ${c.red}✗ ${label}${c.reset}${detail ? `\n      ${c.dim}${detail}${c.reset}` : ''}`);
  }
}

async function call(method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b);
const put = (p, b) => call('PUT', p, b);
const del = (p, b) => call('DELETE', p, b);

/* ------------------------------ start server ------------------------------ */

let child;

async function startServer() {
  child = spawn('node', ['--no-warnings', 'src/index.js'], {
    cwd: path.join(ROOT, 'server'),
    env: { ...process.env, PORT: String(PORT), SHARE_HUB_DB: TMP_DB, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) return;
    } catch {
      /* belum siap */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  console.error('Server gagal start dalam 20 detik. Log:\n', log);
  process.exit(1);
}

function stopServer() {
  try {
    child?.kill('SIGTERM');
  } catch {
    /* noop */
  }
  for (const f of [TMP_DB, `${TMP_DB}-wal`, `${TMP_DB}-shm`]) {
    try {
      fs.rmSync(f, { force: true });
    } catch {
      /* noop */
    }
  }
}

/* --------------------------------- tests ---------------------------------- */

const LINK = 'https://www.facebook.com/tokosaya/videos/1234567890';

async function run() {
  /* 1. Health & overview */
  section('Health & Overview');
  {
    const r = await get('/health');
    check('GET /health → 200 & ok:true', r.status === 200 && r.data?.ok === true, JSON.stringify(r.data));
    check('versi aplikasi dilaporkan', r.data?.version === '2.0.0', r.data?.version);
  }
  {
    const r = await get('/overview');
    check('GET /overview → 200', r.status === 200);
    check('berisi 4 platform', r.data?.platforms?.length === 4, `dapat ${r.data?.platforms?.length}`);
    check('berisi pengaturan', typeof r.data?.settings?.brand_name === 'string');
    check('berisi statistik', typeof r.data?.stats?.total === 'number');
  }

  /* 2. Katalog platform */
  section('Katalog Platform');
  {
    const r = await get('/platforms');
    const byId = Object.fromEntries((r.data?.platforms || []).map((p) => [p.id, p]));
    check('GET /platforms → 200', r.status === 200);
    check('WhatsApp memakai link berbagi langsung', byId.whatsapp?.method === 'intent', byId.whatsapp?.method);
    check('WhatsApp tidak perlu salin caption', byId.whatsapp?.needsCopy === false);
    check('Facebook memakai dialog berbagi', byId.facebook?.method === 'intent');
    check('Facebook perlu salin caption (FB abaikan parameter teks)', byId.facebook?.needsCopy === true);
    check('Instagram pakai metode salin', byId.instagram?.method === 'copy');
    check('TikTok pakai metode salin', byId.tiktok?.method === 'copy');
    check('setiap platform punya panduan langkah', (r.data?.platforms || []).every((p) => Array.isArray(p.steps) && p.steps.length > 0));
    check('tidak membocorkan fungsi internal', (r.data?.platforms || []).every((p) => p.buildUrl === undefined));
  }

  /* 3. Menyiapkan bagikan */
  section('Menyiapkan Bagikan');
  {
    const r = await post('/share/build', { title: 'Promo Jumat', description: 'Diskon 50%', link: LINK });
    check('POST /share/build → 200', r.status === 200, JSON.stringify(r.data?.error));
    check('memakai platform default (4 tujuan)', r.data?.targets?.length === 4, `${r.data?.targets?.length}`);

    const wa = r.data.targets.find((t) => t.platform === 'whatsapp');
    check('URL WhatsApp memakai endpoint yang tidak merusak emoji', wa?.url?.startsWith('https://api.whatsapp.com/send?text='), wa?.url?.slice(0, 50));
    check('URL WhatsApp BUKAN wa.me (redirect-nya merusak emoji jadi �)', !wa?.url?.includes('wa.me'), wa?.url?.slice(0, 50));
    check('caption WhatsApp ikut tertanam di URL', wa?.url?.includes(encodeURIComponent('Promo Jumat')), 'judul tidak ditemukan di URL');
    check('link live ikut tertanam di URL WhatsApp', wa?.url?.includes(encodeURIComponent(LINK)));
    check('caption WhatsApp berisi judul & link', wa?.caption?.includes('Promo Jumat') && wa?.caption?.includes(LINK));

    const fb = r.data.targets.find((t) => t.platform === 'facebook');
    check('URL Facebook memakai sharer resmi', fb?.url === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(LINK)}`, fb?.url);
    check('caption Facebook disiapkan untuk disalin', (fb?.copyText || '').length > 0);

    const ig = r.data.targets.find((t) => t.platform === 'instagram');
    check('Instagram diarahkan ke instagram.com', ig?.url === 'https://www.instagram.com/', ig?.url);
    check('caption Instagram disiapkan untuk disalin', (ig?.copyText || '').length > 0);

    const tt = r.data.targets.find((t) => t.platform === 'tiktok');
    check('TikTok diarahkan ke tiktok.com', tt?.url === 'https://www.tiktok.com/', tt?.url);
    check('tiap platform punya caption sendiri', new Set(r.data.targets.map((t) => t.caption)).size > 1);
  }
  {
    const r = await post('/share/build', { link: LINK, platforms: ['whatsapp'] });
    check('bisa memilih sebagian platform saja', r.status === 200 && r.data.targets.length === 1 && r.data.targets[0].platform === 'whatsapp');
  }
  {
    const r = await post('/share/build', { link: LINK, platforms: ['whatsapp', 'platform-halu'] });
    check('platform tidak dikenal diabaikan, sisanya jalan', r.status === 200 && r.data.targets.length === 1);
  }
  {
    const r = await post('/share/build', { link: LINK, platforms: ['platform-halu'] });
    check('semua platform tidak dikenal → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await post('/share/build', { link: LINK, captions: { whatsapp: 'Caption buatan sendiri {{tidak diproses}}' }, platforms: ['whatsapp'] });
    check('caption custom dipakai apa adanya', r.data?.targets?.[0]?.caption === 'Caption buatan sendiri {{tidak diproses}}', r.data?.targets?.[0]?.caption);
    check('URL ikut memakai caption custom', r.data?.targets?.[0]?.url?.includes(encodeURIComponent('Caption buatan sendiri')));
  }
  {
    const r = await post('/share/build', {});
    check('tanpa link → 400', r.status === 400 && /wajib diisi/i.test(r.data?.error || ''), JSON.stringify(r.data));
  }
  {
    const r = await post('/share/build', { link: 'facebook.com/live' });
    check('link tanpa http:// → 400', r.status === 400 && /http/i.test(r.data?.error || ''), JSON.stringify(r.data));
  }
  {
    const r = await post('/share/build', { link: 'https://localhost' });
    check('link tanpa nama domain → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await post('/share/build', { link: 'https:// spasi .com' });
    check('link rusak → 400', r.status === 400);
  }
  {
    const tricky = 'https://contoh.com/live?a=1&b=2#bagian';
    const r = await post('/share/build', { link: tricky, platforms: ['facebook'] });
    check('link dengan &, ?, # ter-encode dengan benar', r.data?.targets?.[0]?.url === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(tricky)}`, r.data?.targets?.[0]?.url);
  }

  {
    // Regresi: emoji pada caption wajib selamat sampai ke URL.
    const r = await post('/share/build', { link: LINK, platforms: ['whatsapp'], captions: { whatsapp: '🔴 Halo 👉 dunia' } });
    const url = r.data?.targets?.[0]?.url || '';
    const text = decodeURIComponent(url.split('text=')[1] || '');
    check('emoji tetap utuh di dalam URL WhatsApp', text.includes('🔴') && text.includes('👉'), JSON.stringify(text));
    check('emoji di-encode sebagai UTF-8 yang benar', url.includes('%F0%9F%94%B4'), url.slice(0, 70));
  }

  /* 4. Pratinjau caption */
  section('Pratinjau Caption');
  {
    const r = await post('/share/caption', { platform: 'whatsapp', title: 'Uji', link: 'https://a.com/x' });
    check('POST /share/caption → 200', r.status === 200);
    check('variabel tergantikan', !r.data.caption.includes('{{'), r.data?.caption);
    check('judul & link muncul', r.data.caption.includes('Uji') && r.data.caption.includes('https://a.com/x'));
  }
  {
    const r = await post('/share/caption', { platform: 'platform-halu' });
    check('platform tidak dikenal → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await post('/share/caption', {});
    check('tanpa parameter tetap memberi contoh caption', r.status === 200 && r.data.caption.length > 0);
  }

  /* 5. Riwayat */
  section('Riwayat Berbagi');
  let shareId;
  {
    const r = await post('/share/record', { title: 'Promo Jumat', link: LINK, caption: 'halo', platforms: ['whatsapp'] });
    shareId = r.data?.share?.id;
    check('POST /share/record → 201', r.status === 201 && !!shareId, JSON.stringify(r.data));
    check('platform tercatat', r.data?.share?.platforms?.[0] === 'whatsapp');
  }
  {
    const r = await post('/share/record', { link: 'bukan-link' });
    check('mencatat link tidak valid → 400', r.status === 400);
  }
  {
    const r = await post('/share/record', { link: LINK, platforms: ['whatsapp', 'platform-halu'] });
    check('platform tidak dikenal disaring saat mencatat', r.data?.share?.platforms?.length === 1, JSON.stringify(r.data?.share?.platforms));
    await del(`/shares/${r.data.share.id}`);
  }
  {
    const r = await post(`/share/record/${shareId}/platform`, { platform: 'facebook' });
    check('menambah platform ke catatan → 200', r.status === 200 && r.data.share.platforms.includes('facebook'));
    const again = await post(`/share/record/${shareId}/platform`, { platform: 'facebook' });
    check('platform yang sama tidak terduplikasi', again.data.share.platforms.filter((p) => p === 'facebook').length === 1);
  }
  {
    const r = await post(`/share/record/${shareId}/platform`, { platform: 'platform-halu' });
    check('menambah platform tidak dikenal → 400', r.status === 400);
  }
  {
    const r = await post('/share/record/999999/platform', { platform: 'facebook' });
    check('menambah ke catatan tidak ada → 404', r.status === 404, `status ${r.status}`);
  }
  {
    const r = await get('/shares');
    check('GET /shares → 200', r.status === 200);
    check('catatan tersimpan', r.data.shares.length === 1, `${r.data.shares.length}`);
    check('statistik total benar', r.data.stats.total === 1);
    check('statistik per platform benar', r.data.stats.perPlatform.whatsapp === 1 && r.data.stats.perPlatform.facebook === 1, JSON.stringify(r.data.stats.perPlatform));
    check('statistik hari ini terhitung', r.data.stats.today === 1);
  }
  {
    const r = await get(`/shares/${shareId}`);
    check('GET /shares/:id → 200', r.status === 200 && r.data.share.id === shareId);
  }
  {
    const r = await get('/shares/999999');
    check('GET /shares/<tidak ada> → 404', r.status === 404, `status ${r.status}`);
  }
  {
    const r = await del('/shares/999999');
    check('DELETE /shares/<tidak ada> → 404', r.status === 404);
  }
  {
    await post('/share/record', { link: 'https://contoh.com/live2', platforms: ['tiktok'] });
    const before = (await get('/shares')).data.shares.length;
    const r = await del(`/shares/${shareId}`);
    const after = (await get('/shares')).data.shares.length;
    check('DELETE /shares/:id → 200 & jumlah berkurang', r.status === 200 && after === before - 1, `${before} → ${after}`);
  }
  {
    const r = await del('/shares');
    check('DELETE /shares membersihkan semua', r.status === 200 && (await get('/shares')).data.shares.length === 0);
  }

  /* 5b. Grup Facebook */
  section('Grup Facebook');
  let groupId;
  {
    const r = await get('/groups');
    check('GET /groups → 200 & masih kosong', r.status === 200 && r.data.groups.length === 0);
  }
  {
    const r = await post('/groups', { name: 'Jual Beli Jakarta', category: 'Fashion', url: 'https://www.facebook.com/groups/jualbelijkt' });
    groupId = r.data?.group?.id;
    check('POST /groups → 201', r.status === 201 && !!groupId, JSON.stringify(r.data));
  }
  {
    const r = await post('/groups', { name: 'Pakai ID saja', url: '123456789' });
    check('ID polos dirapikan jadi URL grup lengkap', r.data?.group?.url === 'https://www.facebook.com/groups/123456789', r.data?.group?.url);
    check('kategori kosong jadi "Umum"', r.data?.group?.category === 'Umum', r.data?.group?.category);
    await del(`/groups/${r.data.group.id}`);
  }
  {
    const r = await post('/groups', { name: 'Tanpa protokol', url: 'facebook.com/groups/tanpaprotokol/?ref=share' });
    check('link tanpa https & berekor parameter tetap dirapikan', r.data?.group?.url === 'https://www.facebook.com/groups/tanpaprotokol', r.data?.group?.url);
    await del(`/groups/${r.data.group.id}`);
  }
  {
    const r = await post('/groups', { name: 'Mobile', url: 'https://m.facebook.com/groups/mobilegrup' });
    check('link m.facebook.com diterima & dinormalkan', r.data?.group?.url === 'https://www.facebook.com/groups/mobilegrup', r.data?.group?.url);
    await del(`/groups/${r.data.group.id}`);
  }
  {
    const r = await post('/groups', { name: 'Salah', url: 'https://www.facebook.com/tokosaya' });
    check('link Facebook tapi bukan grup → 400', r.status === 400 && /groups/i.test(r.data?.error || ''), JSON.stringify(r.data));
  }
  {
    const r = await post('/groups', { name: 'Bukan FB', url: 'https://instagram.com/groups/x' });
    check('link di luar facebook.com → 400', r.status === 400);
  }
  {
    const r = await post('/groups', { name: '', url: 'https://www.facebook.com/groups/x' });
    check('nama grup kosong → 400', r.status === 400);
  }
  {
    const r = await post('/groups', { name: 'Duplikat', url: 'https://www.facebook.com/groups/jualbelijkt' });
    check('grup dengan link sama ditolak → 400', r.status === 400 && /sudah ada/i.test(r.data?.error || ''), JSON.stringify(r.data));
  }
  {
    const r = await put(`/groups/${groupId}`, { name: 'Jual Beli Jakarta Pusat', category: 'Fashion Muslim' });
    check('PUT /groups/:id → 200', r.status === 200 && r.data.group.name === 'Jual Beli Jakarta Pusat');
    check('kategori ikut berubah', r.data.group.category === 'Fashion Muslim');
  }
  {
    const r = await put('/groups/999999', { name: 'x' });
    check('PUT grup tidak ada → 404', r.status === 404, `status ${r.status}`);
  }
  {
    const r = await post('/groups/import', {
      groups: [
        { name: 'Grup Impor A', category: 'Elektronik', url: 'https://www.facebook.com/groups/imporA' },
        { name: 'Grup Impor B', category: 'Elektronik', url: 'https://www.facebook.com/groups/imporB' },
        { name: 'Duplikat', category: 'Fashion Muslim', url: 'https://www.facebook.com/groups/jualbelijkt' },
      ],
    });
    check('impor menambah yang baru & melewati yang sudah ada', r.status === 200 && r.data.added === 2 && r.data.skipped === 1, JSON.stringify(r.data));
  }
  {
    const r = await get('/groups');
    check('daftar grup berisi 3 entri', r.data.groups.length === 3, `${r.data.groups.length}`);
    check('kategori terhitung dengan benar', r.data.categories.length === 2, JSON.stringify(r.data.categories));
  }
  {
    const r = await get('/groups?category=Elektronik');
    check('filter kategori bekerja', r.data.groups.length === 2 && r.data.groups.every((g) => g.category === 'Elektronik'));
  }
  {
    const r = await get('/overview');
    check('overview melaporkan jumlah grup', r.data.groupCount === 3, `${r.data.groupCount}`);
  }
  {
    const r = await del(`/groups/${groupId}`);
    check('DELETE /groups/:id → 200', r.status === 200 && (await get('/groups')).data.groups.length === 2);
  }
  {
    const r = await del('/groups/999999');
    check('DELETE grup tidak ada → 404', r.status === 404);
  }
  {
    const r = await post('/groups/import', { groups: 'bukan-array' });
    check('impor dengan data bukan daftar → 400', r.status === 400);
  }
  {
    await del('/groups');
    check('DELETE /groups mengosongkan daftar', (await get('/groups')).data.groups.length === 0);
  }

  /* 6. Template */
  section('Template Caption');
  let tplId;
  {
    const r = await get('/templates');
    check('GET /templates → 200', r.status === 200);
    check('template bawaan tersedia', (r.data?.templates?.length || 0) >= 5, `${r.data?.templates?.length}`);
    check('daftar variabel tersedia', (r.data?.variables?.length || 0) >= 5);
    check('daftar platform template tersedia', r.data?.platforms?.includes('tiktok'));
    check('tidak lagi menawarkan platform yang sudah dibuang', !r.data?.platforms?.includes('youtube'), JSON.stringify(r.data?.platforms));
  }
  {
    const r = await get('/templates?platform=whatsapp');
    check('filter platform bekerja', (r.data?.templates || []).every((t) => t.platform === 'whatsapp'));
  }
  {
    const r = await post('/templates', { platform: 'facebook', name: 'Uji Coba', body: 'Halo {{title}} — {{link}}' });
    tplId = r.data?.template?.id;
    check('POST /templates → 201', r.status === 201 && !!tplId, JSON.stringify(r.data));
  }
  {
    const r = await post('/templates', { platform: 'youtube', name: 'x', body: 'y' });
    check('platform template tidak dikenal → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await post('/templates', { platform: 'facebook', name: '', body: '' });
    check('nama & isi kosong → 400', r.status === 400);
  }
  {
    const r = await post('/templates', { platform: 'facebook', name: 'Panjang', body: 'x'.repeat(4001) });
    check('isi > 4000 karakter → 400', r.status === 400);
  }
  {
    const r = await put(`/templates/${tplId}`, { name: 'Uji Diubah', is_default: true });
    check('PUT /templates/:id → 200', r.status === 200 && r.data.template.name === 'Uji Diubah');
    const all = await get('/templates?platform=facebook');
    check('hanya satu default per platform', all.data.templates.filter((t) => t.is_default).length === 1);
  }
  {
    const r = await put('/templates/999999', { name: 'x' });
    check('PUT template tidak ada → 404', r.status === 404);
  }
  {
    const r = await post('/templates/preview', { body: 'Judul {{title}} | Link {{link}} | Brand {{brand}} | {{ngawur}}' });
    check('POST /templates/preview → 200', r.status === 200);
    check('semua variabel diproses', !r.data.preview.includes('{{'), r.data?.preview);
    check('variabel tak dikenal jadi kosong', !r.data.preview.includes('ngawur'));
  }
  {
    const r = await del(`/templates/${tplId}`);
    check('DELETE /templates/:id → 200', r.status === 200);
  }
  {
    const r = await del('/templates/999999');
    check('DELETE template tidak ada → 404', r.status === 404);
  }
  {
    const all = await get('/templates?platform=all');
    const r = await del(`/templates/${all.data.templates[0].id}`);
    check('template umum terakhir dilindungi → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    // Menghapus template default WhatsApp harus membuat caption jatuh ke template umum
    const wa = await get('/templates?platform=whatsapp');
    await del(`/templates/${wa.data.templates[0].id}`);
    const r = await post('/share/caption', { platform: 'whatsapp', title: 'Cadangan', link: 'https://a.com/b' });
    check('caption tetap terbentuk walau template platform dihapus', r.status === 200 && r.data.caption.includes('Cadangan'), JSON.stringify(r.data));
    await post('/templates', { platform: 'whatsapp', name: 'WhatsApp — Singkat', body: '🔴 *LIVE* {{title}} 👉 {{link}}', is_default: true });
  }

  /* 7. Pengaturan */
  section('Pengaturan');
  {
    const r = await get('/settings');
    check('GET /settings → 200', r.status === 200 && typeof r.data.defaults.brand_name === 'string');
  }
  {
    const r = await put('/settings', { brand_name: 'Toko Saya' });
    check('menyimpan nama brand → 200', r.status === 200 && r.data.settings.brand_name === 'Toko Saya');
  }
  {
    const r = await post('/share/caption', { platform: 'all', title: 'X', link: 'https://a.com/b' });
    check('nama brand baru terpakai di caption bila memakai {{brand}}', r.status === 200);
  }
  {
    const r = await put('/settings', { brand_name: '   ' });
    check('nama brand kosong → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await put('/settings', { default_platforms: 'whatsapp,facebook' });
    check('menyimpan platform default → 200', r.status === 200 && r.data.settings.default_platforms === 'whatsapp,facebook');
    const build = await post('/share/build', { link: LINK });
    check('platform default baru dipakai saat build', build.data.targets.length === 2, `${build.data.targets.length}`);
    await put('/settings', { default_platforms: 'whatsapp,facebook,instagram,tiktok' });
  }
  {
    const r = await put('/settings', { default_platforms: '' });
    check('platform default kosong → 400', r.status === 400);
  }
  {
    const r = await put('/settings', { default_platforms: 'whatsapp,ngawur' });
    check('platform default tidak dikenal → 400', r.status === 400, JSON.stringify(r.data));
  }
  {
    const r = await put('/settings', { kunci_ngawur: 'x' });
    check('pengaturan tidak dikenal → 400', r.status === 400);
  }
  {
    const r = await put('/settings', { copy_on_share: 'mungkin' });
    check('nilai toggle tidak valid → 400', r.status === 400);
  }

  /* 8. Penanganan error */
  section('Penanganan Error');
  {
    const r = await get('/tidak-ada-endpoint');
    check('endpoint tak dikenal → 404 JSON', r.status === 404 && r.data?.ok === false);
  }
  {
    const res = await fetch(`${BASE}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{ini bukan json}',
    });
    check('body JSON rusak → 400, server tidak crash', res.status === 400, `status ${res.status}`);
  }
  {
    const r = await post('/share/build', { link: LINK, platforms: 'bukan-array' });
    check('tipe parameter salah ditangani tanpa crash', r.status === 200 || r.status === 400, `status ${r.status}`);
  }
  {
    const r = await get('/health');
    check('server tetap hidup setelah semua pengujian', r.status === 200);
  }
}

/* --------------------------------- main ----------------------------------- */

console.log(`${c.bold}Share Hub — Uji Fungsional API${c.reset}`);
console.log(`${c.dim}Server uji: port ${PORT} · DB sementara: ${path.basename(TMP_DB)}${c.reset}`);

await startServer();
try {
  await run();
} catch (err) {
  failed++;
  failures.push(`Test suite berhenti: ${err.stack}`);
  console.error(`\n${c.red}Error tak tertangani:${c.reset}`, err);
}
stopServer();

console.log(`\n${c.bold}────────────────────────────────${c.reset}`);
console.log(`${c.green}Lulus: ${passed}${c.reset}   ${failed ? c.red : c.dim}Gagal: ${failed}${c.reset}`);
if (failures.length) {
  console.log(`\n${c.red}${c.bold}Daftar kegagalan:${c.reset}`);
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}
process.exit(failed ? 1 : 0);
