// Read-only export. No backup file is created unless every table was read successfully.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const env = Object.fromEntries((await readFile(new URL('../web/.env', import.meta.url), 'utf8')).split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => {
  const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')];
}));
const data = { version: 4, exportedAt: new Date().toISOString() };
try {
  for (const table of ['groups', 'presets', 'templates', 'shares', 'searches', 'settings']) {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const url = new URL(`/rest/v1/${table}`, env.VITE_SUPABASE_URL);
      url.search = new URLSearchParams({ select: '*', order: table === 'settings' ? 'key.asc' : 'id.asc', limit: '500', offset: String(offset) });
      const r = await fetch(url, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} saat membaca ${table}`);
      const page = await r.json();
      if (!Array.isArray(page)) throw new Error('Respons server tidak valid');
      rows.push(...page);
      if (page.length < 500) break;
    }
    data[table] = table === 'settings' ? Object.fromEntries(rows.map(r => [r.key, r.value])) : rows;
    console.log(`${table}: ${rows.length} baris`);
  }
  await mkdir(new URL('../backups/', import.meta.url), { recursive: true });
  const file = new URL(`../backups/supabase-${Date.now()}.json`, import.meta.url);
  await writeFile(file, JSON.stringify(data, null, 2), { mode: 0o600, flag: 'wx' });
  console.log(`Cadangan lengkap: ${file.pathname}`);
} catch (err) {
  console.error(`Ekspor gagal; cadangan tidak dibuat. ${err.message === 'fetch failed' ? 'Tidak dapat terhubung ke Supabase.' : err.message}`);
  process.exitCode = 1;
}
