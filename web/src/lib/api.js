/**
 * ============================================================
 *  ATURAN MAIN APLIKASI — di atas penyimpanan bersama
 * ============================================================
 *  Semua pemeriksaan dan aturan tinggal di sini. Soal DI MANA
 *  data disimpan diurus store.js: Supabase bila kuncinya sudah
 *  diisi (data dipakai bersama semua orang, di perangkat mana
 *  pun), atau localStorage bila belum (data berhenti di
 *  perangkat itu saja).
 *
 *  Bentuk fungsinya tetap async & menyerupai REST, persis
 *  seperti sebelumnya — halaman-halaman UI tidak perlu tahu
 *  penyimpanannya sudah berpindah.
 */
import {
  DEFAULT_SETTINGS,
  GROUP_SEARCH_CATEGORIES,
  GROUP_SEARCH_LOCATIONS,
  GROUP_SEARCH_LOCATIONS_POPULER,
  GROUP_SEARCH_LOCATION_NASIONAL,
  SEED_TEMPLATES,
  TEMPLATE_PLATFORMS,
  TEMPLATE_VARIABLES,
  buildCaption,
  buildShareTargets,
  hasPlatform,
  normalizeGroupUrl,
  pickTemplate,
  platformCatalog,
  renderTemplate,
  templateVars,
  validateLink,
  validatePreset,
  validateSettings,
  validateTemplate,
} from './core.js';
import { REMOTE, store, watchTables } from './store.js';

export { REMOTE, watchTables };

/** Pencarian grup yang disimpan — cukup beberapa terakhir saja. */
const SEARCH_HISTORY_LIMIT = 12;
/** Riwayat berbagi yang disimpan. */
const SHARE_HISTORY_LIMIT = 500;

const nowISO = () => new Date().toISOString();
const clone = (v) => JSON.parse(JSON.stringify(v));
const fail = (message) => {
  throw new Error(message);
};

/**
 * Template bawaan disisipkan lewat schema.sql saat memakai Supabase.
 * Untuk penyimpanan lokal, penyisipannya dilakukan di sini — sekali saja,
 * saat tabelnya benar-benar masih kosong.
 */
let seeding = null;
async function getTemplates() {
  const rows = await store.list('templates');
  if (rows.length) return rows;
  if (REMOTE.enabled) return rows;   // kosong berarti memang sengaja dikosongkan

  // Satu proses penyemaian saja meski dipanggil beberapa kali sekaligus.
  if (!seeding) {
    seeding = (async () => {
      for (const t of SEED_TEMPLATES) await store.insert('templates', { ...t });
      return store.list('templates');
    })().finally(() => {
      seeding = null;
    });
  }
  return seeding;
}

const getGroups = () => store.list('groups');
const getPresets = () => store.list('presets');
const getShares = () => store.list('shares', { order: 'created_at', ascending: false });
const getSearches = () => store.list('searches', { order: 'created_at', ascending: false });

async function getSettings() {
  const saved = await store.settings();
  return { ...DEFAULT_SETTINGS, ...saved };
}

/* -------------------------------- statistik ------------------------------- */

function shareStats(shares) {
  const perPlatform = {};
  for (const s of shares) for (const p of s.platforms || []) perPlatform[p] = (perPlatform[p] || 0) + 1;
  const today = new Date().toISOString().slice(0, 10);
  return {
    total: shares.length,
    today: shares.filter((s) => String(s.created_at).slice(0, 10) === today).length,
    perPlatform,
  };
}

function groupCategories(groups) {
  const counts = new Map();
  for (const g of groups) counts.set(g.category, (counts.get(g.category) || 0) + 1);
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => a.category.localeCompare(b.category));
}

/** Bentuk baris pencarian di database (category_label) ke bentuk yang dipakai UI. */
const toSearch = (row) => ({
  id: row.id,
  query: row.query,
  category: row.category,
  categoryLabel: row.category_label ?? row.categoryLabel ?? '',
  location: row.location,
  keyword: row.keyword,
  created_at: row.created_at,
});

/* ---------------------------------- API ----------------------------------- */

export const api = {
  async health() {
    return {
      ok: true,
      service: 'share-hub',
      version: '3.1.0',
      storage: REMOTE.enabled ? 'supabase' : 'localStorage',
      shared: REMOTE.enabled,
    };
  },

  /** Status penyimpanan — dipakai untuk memberi tahu pengguna data ini bersama atau tidak. */
  async storageStatus() {
    return { ok: true, shared: REMOTE.enabled, problem: REMOTE.problem };
  },

  async overview() {
    const [settings, shares, groups] = await Promise.all([getSettings(), getShares(), getGroups()]);
    return {
      ok: true,
      settings,
      platforms: platformCatalog(),
      stats: shareStats(shares),
      recent: shares.slice(0, 5),
      groupCount: groups.length,
      groupCategories: groupCategories(groups),
      shared: REMOTE.enabled,
    };
  },

  async platforms() {
    return { ok: true, platforms: platformCatalog() };
  },

  /* --------------------------------- share -------------------------------- */

  async buildShare({ title, description, link, platforms, captions } = {}) {
    const [templates, settings] = await Promise.all([getTemplates(), getSettings()]);
    const res = buildShareTargets({ title, description, link, platforms, captions, templates, settings });
    if (!res.ok) fail(res.error);
    return { ok: true, link: res.link, targets: res.targets };
  },

  async caption({ platform, title, description, link } = {}) {
    if (platform && platform !== 'all' && !hasPlatform(platform)) fail(`Platform "${platform}" tidak dikenal`);
    const [templates, settings] = await Promise.all([getTemplates(), getSettings()]);
    const caption = buildCaption(templates, platform || 'all', {
      title: title || 'Judul Siaran Contoh',
      description: description || '',
      link: link || 'https://contoh.com/live/abc123',
      brand: settings.brand_name,
    });
    return { ok: true, caption, length: caption.length };
  },

  async recordShare({ title, description, link, caption, platforms } = {}) {
    const check = validateLink(link);
    if (!check.ok) fail(check.error);
    const share = await store.insert('shares', {
      title: String(title || '').slice(0, 300),
      description: String(description || '').slice(0, 2000),
      link: check.link,
      caption: String(caption || '').slice(0, 4000),
      platforms: (Array.isArray(platforms) ? platforms : []).filter(hasPlatform),
      created_at: nowISO(),
    });
    await trimHistory();
    return { ok: true, share: clone(share) };
  },

  async recordPlatform(id, platform) {
    if (!hasPlatform(platform)) fail(`Platform "${platform}" tidak dikenal`);
    const shares = await getShares();
    const found = shares.find((s) => Number(s.id) === Number(id));
    if (!found) fail('Catatan tidak ditemukan');
    const platforms = found.platforms || [];
    if (platforms.includes(platform)) return { ok: true, share: clone(found) };
    const updated = await store.update('shares', found.id, { platforms: [...platforms, platform] });
    return { ok: true, share: clone(updated || { ...found, platforms: [...platforms, platform] }) };
  },

  /* -------------------------------- riwayat ------------------------------- */

  async shares(limit = 100) {
    const all = await getShares();
    return { ok: true, shares: clone(all.slice(0, Number(limit) || 100)), stats: shareStats(all) };
  },

  async share(id) {
    const found = (await getShares()).find((s) => Number(s.id) === Number(id));
    if (!found) fail('Catatan tidak ditemukan');
    return { ok: true, share: clone(found) };
  },

  async deleteShare(id) {
    const removed = await store.remove('shares', id);
    if (!removed) fail('Catatan tidak ditemukan');
    return { ok: true };
  },

  async clearShares() {
    await store.clear('shares');
    return { ok: true };
  },

  /* ------------------------ judul & deskripsi bersama ---------------------- */
  /*
   * Sekali ditambahkan, judul & deskripsi ini bisa dipakai siapa saja tanpa
   * perlu mengetik ulang — itulah gunanya disimpan di server, bukan di
   * masing-masing browser.
   */

  async presets() {
    const rows = await getPresets();
    return { ok: true, presets: clone(sortPresets(rows)) };
  },

  async createPreset({ title, description, link } = {}) {
    const errors = validatePreset({ title, description, link });
    if (errors.length) fail(errors.join(', '));

    const cleanTitle = String(title).trim();
    const cleanDesc = String(description || '').trim();
    const cleanLink = String(link || '').trim();

    const existing = await getPresets();
    const dup = existing.find((p) => p.title.toLowerCase() === cleanTitle.toLowerCase());
    if (dup) fail(`Judul "${cleanTitle}" sudah ada dalam daftar`);

    try {
      const preset = await store.insert('presets', { title: cleanTitle, description: cleanDesc, link: cleanLink });
      return { ok: true, preset: clone(preset) };
    } catch (err) {
      // Orang lain menyimpan judul yang sama pada saat bersamaan
      if (err.message === 'DUPLIKAT') fail(`Judul "${cleanTitle}" baru saja ditambahkan orang lain`);
      throw err;
    }
  },

  async updatePreset(id, { title, description, link } = {}) {
    const presets = await getPresets();
    const found = presets.find((p) => Number(p.id) === Number(id));
    if (!found) fail('Judul tidak ditemukan');

    const next = {
      title: title ?? found.title,
      description: description ?? found.description,
      link: link ?? found.link ?? '',
    };
    const errors = validatePreset(next);
    if (errors.length) fail(errors.join(', '));

    const cleanTitle = String(next.title).trim();
    const clash = presets.find((p) => p.title.toLowerCase() === cleanTitle.toLowerCase() && Number(p.id) !== Number(found.id));
    if (clash) fail(`Judul "${cleanTitle}" sudah dipakai`);

    const updated = await store.update('presets', found.id, {
      title: cleanTitle,
      description: String(next.description || '').trim(),
      link: String(next.link || '').trim(),
    });
    return { ok: true, preset: clone(updated || found) };
  },

  async deletePreset(id) {
    const removed = await store.remove('presets', id);
    if (!removed) fail('Judul tidak ditemukan');
    return { ok: true };
  },

  /* ----------------------------- grup facebook ---------------------------- */

  async groups(category) {
    const all = await getGroups();
    const sorted = sortGroups(all);
    const list = category ? sorted.filter((g) => g.category === category) : sorted;
    return { ok: true, groups: clone(list), categories: groupCategories(all) };
  },

  async createGroup({ name, category, url } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) fail('Nama grup wajib diisi');
    if (cleanName.length > 120) fail('Nama grup maksimal 120 karakter');
    const cat = String(category || '').trim() || 'Umum';
    if (cat.length > 60) fail('Kategori maksimal 60 karakter');

    const norm = normalizeGroupUrl(url);
    if (!norm.ok) fail(norm.error);

    const groups = await getGroups();
    const dup = groups.find((g) => g.url === norm.url);
    if (dup) fail(`Grup ini sudah ada dalam daftar dengan nama "${dup.name}"`);

    try {
      const group = await store.insert('groups', { name: cleanName, category: cat, url: norm.url });
      return { ok: true, group: clone(group) };
    } catch (err) {
      if (err.message === 'DUPLIKAT') fail('Grup ini sudah ada dalam daftar');
      throw err;
    }
  },

  async updateGroup(id, { name, category, url } = {}) {
    const groups = await getGroups();
    const found = groups.find((g) => Number(g.id) === Number(id));
    if (!found) fail('Grup tidak ditemukan');

    const cleanName = String(name ?? found.name).trim();
    if (!cleanName) fail('Nama grup wajib diisi');
    const cat = String(category ?? found.category).trim() || 'Umum';
    const norm = normalizeGroupUrl(url ?? found.url);
    if (!norm.ok) fail(norm.error);

    const clash = groups.find((g) => g.url === norm.url && Number(g.id) !== Number(found.id));
    if (clash) fail(`Link ini sudah dipakai grup "${clash.name}"`);

    const updated = await store.update('groups', found.id, { name: cleanName, category: cat, url: norm.url });
    return { ok: true, group: clone(updated || found) };
  },

  async deleteGroup(id) {
    const removed = await store.remove('groups', id);
    if (!removed) fail('Grup tidak ditemukan');
    return { ok: true };
  },

  async clearGroups() {
    await store.clear('groups');
    return { ok: true };
  },

  /**
   * Memasukkan banyak grup sekaligus (dari berkas CSV/Excel).
   * Baris yang bermasalah dilaporkan satu per satu — impor tidak dibatalkan
   * seluruhnya hanya karena ada satu baris yang salah.
   */
  async importGroups(list) {
    if (!Array.isArray(list)) fail('Data impor harus berupa daftar');
    let added = 0;
    let skipped = 0;
    const failed = [];
    for (const item of list.slice(0, 500)) {
      try {
        await this.createGroup(item);
        added += 1;
      } catch (err) {
        if (/sudah ada dalam daftar/.test(err.message)) skipped += 1;
        else failed.push(`${item?.name || '(tanpa nama)'}: ${err.message}`);
      }
    }
    return { ok: true, added, skipped, failed };
  },

  /* --------------------------- cari grup facebook ------------------------- */

  /** Bahan isian filter: daftar kategori & lokasi. */
  async searchCatalog() {
    return {
      ok: true,
      categories: GROUP_SEARCH_CATEGORIES.map((c) => ({ ...c })),
      locations: [...GROUP_SEARCH_LOCATIONS],
      popularLocations: [...GROUP_SEARCH_LOCATIONS_POPULER],
      nationalLocation: { ...GROUP_SEARCH_LOCATION_NASIONAL },
    };
  },

  async groupSearches() {
    const rows = await getSearches();
    return { ok: true, searches: rows.map(toSearch) };
  },

  /** Catat pencarian yang benar-benar dibuka. Kata kunci sama tidak digandakan. */
  async recordGroupSearch({ query, category, categoryLabel, location, keyword } = {}) {
    const q = String(query || '').trim();
    if (!q) fail('Kata kunci pencarian kosong');

    const existing = await getSearches();
    const previous = existing.find((s) => s.query === q.slice(0, 120));
    if (previous) await store.remove('searches', previous.id);

    const entry = await store.insert('searches', {
      query: q.slice(0, 120),
      category: String(category || '').slice(0, 60),
      category_label: String(categoryLabel || '').slice(0, 60),
      location: String(location || '').slice(0, 60),
      keyword: String(keyword || '').slice(0, 60),
      created_at: nowISO(),
    });

    // Sisakan yang terbaru saja
    const after = await getSearches();
    for (const old of after.slice(SEARCH_HISTORY_LIMIT)) await store.remove('searches', old.id);

    return { ok: true, search: toSearch(entry) };
  },

  async deleteGroupSearch(id) {
    const removed = await store.remove('searches', id);
    if (!removed) fail('Pencarian tidak ditemukan');
    return { ok: true };
  },

  async clearGroupSearches() {
    await store.clear('searches');
    return { ok: true };
  },

  /* ------------------------------- template ------------------------------- */

  async templates(platform) {
    const all = await getTemplates();
    const list = platform ? all.filter((t) => t.platform === platform) : all;
    return {
      ok: true,
      templates: clone(sortTemplates(list)),
      variables: TEMPLATE_VARIABLES,
      platforms: TEMPLATE_PLATFORMS,
    };
  },

  async createTemplate({ platform, name, body, is_default } = {}) {
    const errors = validateTemplate({ platform, name, body });
    if (errors.length) fail(errors.join(', '));
    // Satu platform hanya boleh punya satu template default
    if (is_default) await store.updateWhere('templates', { platform }, { is_default: false });
    const tpl = await store.insert('templates', {
      platform,
      name: String(name).trim(),
      body,
      is_default: !!is_default,
    });
    return { ok: true, template: clone(tpl) };
  },

  async updateTemplate(id, { platform, name, body, is_default } = {}) {
    const templates = await getTemplates();
    const found = templates.find((t) => Number(t.id) === Number(id));
    if (!found) fail('Template tidak ditemukan');

    const next = {
      platform: platform ?? found.platform,
      name: name ?? found.name,
      body: body ?? found.body,
      is_default: is_default === undefined ? found.is_default : !!is_default,
    };
    const errors = validateTemplate(next);
    if (errors.length) fail(errors.join(', '));

    if (next.is_default) await store.updateWhere('templates', { platform: next.platform }, { is_default: false });
    const updated = await store.update('templates', found.id, { ...next, name: String(next.name).trim() });
    return { ok: true, template: clone(updated || found) };
  },

  async deleteTemplate(id) {
    const templates = await getTemplates();
    const found = templates.find((t) => Number(t.id) === Number(id));
    if (!found) fail('Template tidak ditemukan');

    const siblings = templates.filter((t) => t.platform === found.platform);
    if (found.is_default && siblings.length <= 1 && found.platform === 'all') {
      fail('Template umum terakhir tidak boleh dihapus — sistem butuh minimal satu template cadangan.');
    }
    await store.remove('templates', found.id);

    // Tanda "default" diwariskan supaya platform itu tidak kehilangan acuan
    if (found.is_default) {
      const heir = templates.find((t) => t.platform === found.platform && Number(t.id) !== Number(found.id));
      if (heir) await store.update('templates', heir.id, { is_default: true });
    }
    return { ok: true };
  },

  async previewTemplate({ body, platform, title, description, link } = {}) {
    const settings = await getSettings();
    // Tanpa body, pakai isi mentah template default platform tersebut
    const source = body !== undefined ? body : pickTemplate(await getTemplates(), platform || 'all').body;
    const preview = renderTemplate(
      source,
      templateVars({
        title: title || 'Judul Siaran Contoh',
        description: description || 'Deskripsi singkat siaran Anda.',
        link: link || 'https://contoh.com/live/abc123',
        brand: settings.brand_name,
      })
    );
    return { ok: true, preview, length: preview.length };
  },

  /* ------------------------------ pengaturan ------------------------------ */

  async settings() {
    return { ok: true, settings: await getSettings(), defaults: { ...DEFAULT_SETTINGS } };
  },

  async updateSettings(payload) {
    const { errors, applied } = validateSettings(payload);
    if (errors.length) fail(errors.join('; '));
    await store.saveSettings(applied);
    return { ok: true, settings: await getSettings() };
  },

  /* --------------------------- cadangan seluruh data ---------------------- */

  async exportAll() {
    const [settings, templates, groups, presets, shares, searches] = await Promise.all([
      getSettings(),
      getTemplates(),
      getGroups(),
      getPresets(),
      getShares(),
      getSearches(),
    ]);
    return {
      ok: true,
      data: { version: 4, exportedAt: nowISO(), settings, templates, groups, presets, shares, searches: searches.map(toSearch) },
    };
  },

  async importAll(data) {
    if (!data || typeof data !== 'object') fail('Data cadangan tidak valid');
    if (Array.isArray(data.settings) || typeof data.settings !== 'object') fail('Bagian pengaturan pada cadangan rusak');
    if (!Array.isArray(data.templates) || !Array.isArray(data.groups)) fail('Bagian template/grup pada cadangan rusak');

    const { errors, applied } = validateSettings(data.settings);
    if (errors.length) fail(`Pengaturan pada cadangan bermasalah: ${errors.join('; ')}`);

    await store.saveSettings(applied);

    /*
     * Isi lama dikosongkan dulu lalu diisi ulang. `id` dari cadangan sengaja
     * dibuang: di Supabase nomornya dibuatkan sendiri oleh database, dan
     * memaksakan nomor lama justru bisa bentrok dengan data orang lain.
     */
    await replaceAll('templates', data.templates, ({ platform, name, body, is_default }) => ({
      platform,
      name,
      body,
      is_default: !!is_default,
    }));
    await replaceAll('groups', data.groups, ({ name, category, url }) => ({ name, category: category || 'Umum', url }));
    await replaceAll('presets', data.presets, ({ title, description, link }) => ({
      title,
      description: description || '',
      link: link || '',
    }));
    await replaceAll('shares', data.shares, ({ title, description, link, caption, platforms, created_at }) => ({
      title: title || '',
      description: description || '',
      link,
      caption: caption || '',
      platforms: Array.isArray(platforms) ? platforms : [],
      created_at: created_at || nowISO(),
    }));
    await replaceAll(
      'searches',
      (data.searches || []).slice(0, SEARCH_HISTORY_LIMIT),
      ({ query, category, categoryLabel, category_label, location, keyword }) => ({
        query,
        category: category || '',
        category_label: categoryLabel || category_label || '',
        location: location || '',
        keyword: keyword || '',
      })
    );

    return { ok: true };
  },
};

/* ------------------------------- pembantu --------------------------------- */

/** Buang riwayat paling lama supaya tabelnya tidak tumbuh tanpa batas. */
async function trimHistory() {
  const shares = await getShares();
  for (const old of shares.slice(SHARE_HISTORY_LIMIT)) await store.remove('shares', old.id);
}

/** Kosongkan satu tabel lalu isi ulang dari daftar cadangan. */
async function replaceAll(table, list, shape) {
  if (!Array.isArray(list)) return;
  await store.clear(table);
  for (const row of list) {
    try {
      await store.insert(table, shape(row));
    } catch {
      /* satu baris rusak tidak boleh membatalkan seluruh pemulihan */
    }
  }
}

function sortGroups(list) {
  return [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

function sortPresets(list) {
  return [...list].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

function sortTemplates(list) {
  return [...list].sort(
    (a, b) => a.platform.localeCompare(b.platform) || Number(b.is_default) - Number(a.is_default) || a.id - b.id
  );
}

/* ------------------------------- clipboard -------------------------------- */

/**
 * Menyalin teks secara SINKRON (tanpa await) agar masih berada di dalam
 * "user gesture" — penting karena setelahnya kita langsung membuka tab baru.
 * Clipboard API yang async bisa ditolak browser begitu fokus pindah ke tab baru.
 */
export function copySync(text) {
  const value = String(text ?? '');
  if (!value) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return true;
  } catch {
    /* lanjut ke cadangan */
  }
  try {
    navigator.clipboard?.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export async function copyAsync(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* lanjut ke cadangan */
  }
  return copySync(value);
}
