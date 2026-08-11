/**
 * ============================================================
 *  PENYIMPANAN & "API" LOKAL — semua di dalam browser
 * ============================================================
 *  Tidak ada server. Data tersimpan di localStorage perangkat ini,
 *  persis seperti aplikasi catatan luring.
 *
 *  Bentuk fungsinya sengaja dibuat async & menyerupai REST supaya
 *  halaman-halaman UI tidak perlu diubah, dan supaya suatu saat
 *  gampang dipindah kembali ke server sungguhan bila diperlukan.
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
  validateSettings,
  validateTemplate,
} from './core.js';

const NS = 'sharehub';
const KEY = {
  templates: `${NS}:templates`,
  groups: `${NS}:groups`,
  shares: `${NS}:shares`,
  searches: `${NS}:searches`,
  settings: `${NS}:settings`,
  seq: `${NS}:seq`,
};

/** Pencarian grup yang disimpan — cukup beberapa terakhir saja. */
const SEARCH_HISTORY_LIMIT = 12;

/* ------------------------------ penyimpanan ------------------------------- */

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    // Kuota penuh atau mode privat yang memblokir penyimpanan
    throw new Error(
      `Gagal menyimpan ke penyimpanan browser (${err.name}). Coba kosongkan riwayat lama, atau matikan mode penyamaran.`
    );
  }
}

function nextId() {
  const n = Number(read(KEY.seq, 0)) + 1;
  write(KEY.seq, n);
  return n;
}

const nowISO = () => new Date().toISOString();
const clone = (v) => JSON.parse(JSON.stringify(v));
const fail = (message) => {
  throw new Error(message);
};

/** Isi data awal sekali saja saat pertama kali dibuka. */
function ensureSeeded() {
  if (read(KEY.templates, null) === null) {
    const ts = nowISO();
    write(
      KEY.templates,
      SEED_TEMPLATES.map((t) => ({ id: nextId(), ...t, created_at: ts, updated_at: ts }))
    );
  }
  if (read(KEY.groups, null) === null) write(KEY.groups, []);
  if (read(KEY.shares, null) === null) write(KEY.shares, []);
  if (read(KEY.searches, null) === null) write(KEY.searches, []);
  if (read(KEY.settings, null) === null) write(KEY.settings, { ...DEFAULT_SETTINGS });
}

const getTemplates = () => {
  ensureSeeded();
  return read(KEY.templates, []);
};
const getGroups = () => {
  ensureSeeded();
  return read(KEY.groups, []);
};
const getShares = () => {
  ensureSeeded();
  return read(KEY.shares, []);
};
const getSearches = () => {
  ensureSeeded();
  return read(KEY.searches, []);
};
const getSettings = () => {
  ensureSeeded();
  return { ...DEFAULT_SETTINGS, ...read(KEY.settings, {}) };
};

/* -------------------------------- statistik ------------------------------- */

function shareStats() {
  const shares = getShares();
  const perPlatform = {};
  for (const s of shares) for (const p of s.platforms || []) perPlatform[p] = (perPlatform[p] || 0) + 1;
  const today = new Date().toISOString().slice(0, 10);
  return {
    total: shares.length,
    today: shares.filter((s) => String(s.created_at).slice(0, 10) === today).length,
    perPlatform,
  };
}

function groupCategories() {
  const counts = new Map();
  for (const g of getGroups()) counts.set(g.category, (counts.get(g.category) || 0) + 1);
  return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => a.category.localeCompare(b.category));
}

/* ---------------------------------- API ----------------------------------- */

export const api = {
  async health() {
    return { ok: true, service: 'share-hub', version: '3.0.0', storage: 'localStorage' };
  },

  async overview() {
    return {
      ok: true,
      settings: getSettings(),
      platforms: platformCatalog(),
      stats: shareStats(),
      recent: getShares().slice(0, 5),
      groupCount: getGroups().length,
      groupCategories: groupCategories(),
    };
  },

  async platforms() {
    return { ok: true, platforms: platformCatalog() };
  },

  /* --------------------------------- share -------------------------------- */

  async buildShare({ title, description, link, platforms, captions } = {}) {
    const res = buildShareTargets({
      title,
      description,
      link,
      platforms,
      captions,
      templates: getTemplates(),
      settings: getSettings(),
    });
    if (!res.ok) fail(res.error);
    return { ok: true, link: res.link, targets: res.targets };
  },

  async caption({ platform, title, description, link } = {}) {
    if (platform && platform !== 'all' && !hasPlatform(platform)) fail(`Platform "${platform}" tidak dikenal`);
    const settings = getSettings();
    const caption = buildCaption(getTemplates(), platform || 'all', {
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
    const share = {
      id: nextId(),
      title: String(title || '').slice(0, 300),
      description: String(description || '').slice(0, 2000),
      link: check.link,
      caption: String(caption || '').slice(0, 4000),
      platforms: (Array.isArray(platforms) ? platforms : []).filter(hasPlatform),
      created_at: nowISO(),
    };
    write(KEY.shares, [share, ...getShares()].slice(0, 500));
    return { ok: true, share: clone(share) };
  },

  async recordPlatform(id, platform) {
    if (!hasPlatform(platform)) fail(`Platform "${platform}" tidak dikenal`);
    const shares = getShares();
    const found = shares.find((s) => s.id === Number(id));
    if (!found) fail('Catatan tidak ditemukan');
    if (!found.platforms.includes(platform)) found.platforms = [...found.platforms, platform];
    write(KEY.shares, shares);
    return { ok: true, share: clone(found) };
  },

  /* -------------------------------- riwayat ------------------------------- */

  async shares(limit = 100) {
    return { ok: true, shares: getShares().slice(0, Number(limit) || 100), stats: shareStats() };
  },

  async share(id) {
    const found = getShares().find((s) => s.id === Number(id));
    if (!found) fail('Catatan tidak ditemukan');
    return { ok: true, share: clone(found) };
  },

  async deleteShare(id) {
    const shares = getShares();
    const next = shares.filter((s) => s.id !== Number(id));
    if (next.length === shares.length) fail('Catatan tidak ditemukan');
    write(KEY.shares, next);
    return { ok: true };
  },

  async clearShares() {
    write(KEY.shares, []);
    return { ok: true };
  },

  /* ----------------------------- grup facebook ---------------------------- */

  async groups(category) {
    const all = getGroups();
    const list = category ? all.filter((g) => g.category === category) : all;
    return { ok: true, groups: clone(list), categories: groupCategories() };
  },

  async createGroup({ name, category, url } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) fail('Nama grup wajib diisi');
    if (cleanName.length > 120) fail('Nama grup maksimal 120 karakter');
    const cat = String(category || '').trim() || 'Umum';
    if (cat.length > 60) fail('Kategori maksimal 60 karakter');

    const norm = normalizeGroupUrl(url);
    if (!norm.ok) fail(norm.error);

    const groups = getGroups();
    const dup = groups.find((g) => g.url === norm.url);
    if (dup) fail(`Grup ini sudah ada dalam daftar dengan nama "${dup.name}"`);

    const ts = nowISO();
    const group = { id: nextId(), name: cleanName, category: cat, url: norm.url, created_at: ts, updated_at: ts };
    write(KEY.groups, sortGroups([...groups, group]));
    return { ok: true, group: clone(group) };
  },

  async updateGroup(id, { name, category, url } = {}) {
    const groups = getGroups();
    const found = groups.find((g) => g.id === Number(id));
    if (!found) fail('Grup tidak ditemukan');

    const cleanName = String(name ?? found.name).trim();
    if (!cleanName) fail('Nama grup wajib diisi');
    const cat = String(category ?? found.category).trim() || 'Umum';
    const norm = normalizeGroupUrl(url ?? found.url);
    if (!norm.ok) fail(norm.error);

    const clash = groups.find((g) => g.url === norm.url && g.id !== found.id);
    if (clash) fail(`Link ini sudah dipakai grup "${clash.name}"`);

    Object.assign(found, { name: cleanName, category: cat, url: norm.url, updated_at: nowISO() });
    write(KEY.groups, sortGroups(groups));
    return { ok: true, group: clone(found) };
  },

  async deleteGroup(id) {
    const groups = getGroups();
    const next = groups.filter((g) => g.id !== Number(id));
    if (next.length === groups.length) fail('Grup tidak ditemukan');
    write(KEY.groups, next);
    return { ok: true };
  },

  async clearGroups() {
    write(KEY.groups, []);
    return { ok: true };
  },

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
    return { ok: true, searches: clone(getSearches()) };
  },

  /** Catat pencarian yang benar-benar dibuka. Kata kunci sama tidak digandakan. */
  async recordGroupSearch({ query, category, categoryLabel, location, keyword } = {}) {
    const q = String(query || '').trim();
    if (!q) fail('Kata kunci pencarian kosong');
    const entry = {
      id: nextId(),
      query: q.slice(0, 120),
      category: String(category || '').slice(0, 60),
      categoryLabel: String(categoryLabel || '').slice(0, 60),
      location: String(location || '').slice(0, 60),
      keyword: String(keyword || '').slice(0, 60),
      created_at: nowISO(),
    };
    const rest = getSearches().filter((s) => s.query !== entry.query);
    write(KEY.searches, [entry, ...rest].slice(0, SEARCH_HISTORY_LIMIT));
    return { ok: true, search: clone(entry) };
  },

  async deleteGroupSearch(id) {
    const list = getSearches();
    const next = list.filter((s) => s.id !== Number(id));
    if (next.length === list.length) fail('Pencarian tidak ditemukan');
    write(KEY.searches, next);
    return { ok: true };
  },

  async clearGroupSearches() {
    write(KEY.searches, []);
    return { ok: true };
  },

  /* ------------------------------- template ------------------------------- */

  async templates(platform) {
    const all = getTemplates();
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
    const templates = getTemplates();
    if (is_default) for (const t of templates) if (t.platform === platform) t.is_default = false;
    const ts = nowISO();
    const tpl = { id: nextId(), platform, name: String(name).trim(), body, is_default: !!is_default, created_at: ts, updated_at: ts };
    write(KEY.templates, [...templates, tpl]);
    return { ok: true, template: clone(tpl) };
  },

  async updateTemplate(id, { platform, name, body, is_default } = {}) {
    const templates = getTemplates();
    const found = templates.find((t) => t.id === Number(id));
    if (!found) fail('Template tidak ditemukan');

    const next = {
      platform: platform ?? found.platform,
      name: name ?? found.name,
      body: body ?? found.body,
      is_default: is_default === undefined ? found.is_default : !!is_default,
    };
    const errors = validateTemplate(next);
    if (errors.length) fail(errors.join(', '));

    if (next.is_default) for (const t of templates) if (t.platform === next.platform && t.id !== found.id) t.is_default = false;
    Object.assign(found, next, { name: String(next.name).trim(), updated_at: nowISO() });
    write(KEY.templates, templates);
    return { ok: true, template: clone(found) };
  },

  async deleteTemplate(id) {
    const templates = getTemplates();
    const found = templates.find((t) => t.id === Number(id));
    if (!found) fail('Template tidak ditemukan');

    const siblings = templates.filter((t) => t.platform === found.platform);
    if (found.is_default && siblings.length <= 1 && found.platform === 'all') {
      fail('Template umum terakhir tidak boleh dihapus — sistem butuh minimal satu template cadangan.');
    }
    let next = templates.filter((t) => t.id !== found.id);
    if (found.is_default) {
      const heir = next.find((t) => t.platform === found.platform);
      if (heir) heir.is_default = true;
    }
    write(KEY.templates, next);
    return { ok: true };
  },

  async previewTemplate({ body, platform, title, description, link } = {}) {
    const settings = getSettings();
    // Tanpa body, pakai isi mentah template default platform tersebut
    const source = body !== undefined ? body : pickTemplate(getTemplates(), platform || 'all').body;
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
    return { ok: true, settings: getSettings(), defaults: { ...DEFAULT_SETTINGS } };
  },

  async updateSettings(payload) {
    const { errors, applied } = validateSettings(payload);
    if (errors.length) fail(errors.join('; '));
    write(KEY.settings, { ...getSettings(), ...applied });
    return { ok: true, settings: getSettings() };
  },

  /* --------------------------- cadangan seluruh data ---------------------- */

  async exportAll() {
    return {
      ok: true,
      data: {
        version: 3,
        exportedAt: nowISO(),
        settings: getSettings(),
        templates: getTemplates(),
        groups: getGroups(),
        shares: getShares(),
        searches: getSearches(),
      },
    };
  },

  async importAll(data) {
    if (!data || typeof data !== 'object') fail('Data cadangan tidak valid');
    if (Array.isArray(data.settings) || typeof data.settings !== 'object') fail('Bagian pengaturan pada cadangan rusak');
    if (!Array.isArray(data.templates) || !Array.isArray(data.groups)) fail('Bagian template/grup pada cadangan rusak');

    const { errors, applied } = validateSettings(data.settings);
    if (errors.length) fail(`Pengaturan pada cadangan bermasalah: ${errors.join('; ')}`);

    write(KEY.settings, { ...DEFAULT_SETTINGS, ...applied });
    write(KEY.templates, data.templates);
    write(KEY.groups, sortGroups(data.groups));
    write(KEY.shares, Array.isArray(data.shares) ? data.shares : []);
    write(KEY.searches, Array.isArray(data.searches) ? data.searches.slice(0, SEARCH_HISTORY_LIMIT) : []);

    const maxId = Math.max(
      0,
      ...[...data.templates, ...data.groups, ...(data.shares || []), ...(data.searches || [])].map((x) => Number(x?.id) || 0)
    );
    write(KEY.seq, maxId);
    return { ok: true };
  },
};

function sortGroups(list) {
  return [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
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
