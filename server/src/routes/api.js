import express from 'express';
import { getAllSettings, setSetting, DEFAULT_SETTINGS } from '../db.js';
import { logger } from '../logger.js';
import * as templates from '../services/templates.js';
import * as history from '../services/history.js';
import * as groups from '../services/groups.js';
import { PLATFORMS, platformCatalog, hasPlatform, buildShareTargets, buildCaption, renderTemplate, templateVars, validateLink } from '../services/share.js';

const router = express.Router();

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fail = (res, code, message) => res.status(code).json({ ok: false, error: message });

/* -------------------------------- health --------------------------------- */

router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'share-hub', version: '2.0.0', time: new Date().toISOString() });
});

/* ------------------------------- overview -------------------------------- */

router.get('/overview', (req, res) => {
  res.json({
    ok: true,
    settings: getAllSettings(),
    platforms: platformCatalog(),
    stats: history.shareStats(),
    recent: history.listShares({ limit: 5 }),
    groupCount: groups.listGroups().length,
    groupCategories: groups.listCategories(),
  });
});

/* ------------------------------- platforms -------------------------------- */

router.get('/platforms', (req, res) => {
  res.json({ ok: true, platforms: platformCatalog() });
});

/* --------------------------------- share ---------------------------------- */

/** Siapkan link & caption untuk semua platform tujuan. */
router.post('/share/build', (req, res) => {
  const { title, description, link, platforms, captions } = req.body || {};
  const result = buildShareTargets({ title, description, link, platforms, captions });
  if (!result.ok) return fail(res, 400, result.error);
  res.json({ ok: true, link: result.link, targets: result.targets });
});

/** Caption satu platform saja (dipakai untuk pratinjau langsung di UI). */
router.post('/share/caption', (req, res) => {
  const { platform, title, description, link } = req.body || {};
  if (platform && platform !== 'all' && !hasPlatform(platform)) {
    return fail(res, 400, `Platform "${platform}" tidak dikenal`);
  }
  const settings = getAllSettings();
  const caption = buildCaption(platform || 'all', {
    title: title || 'Judul Siaran Contoh',
    description: description || '',
    link: link || 'https://contoh.com/live/abc123',
    brand: settings.brand_name,
  });
  res.json({ ok: true, caption, length: caption.length });
});

/** Catat bahwa sebuah link sudah dibagikan. */
router.post('/share/record', (req, res) => {
  const { title, description, link, caption, platforms } = req.body || {};
  const check = validateLink(link);
  if (!check.ok) return fail(res, 400, check.error);
  const list = Array.isArray(platforms) ? platforms.filter(hasPlatform) : [];
  const share = history.recordShare({ title, description, link: check.link, caption, platforms: list });
  logger.info('share', `Dibagikan ke ${list.join(', ') || '-'}: ${check.link}`);
  res.status(201).json({ ok: true, share });
});

/** Tambah satu platform ke catatan yang sudah ada. */
router.post('/share/record/:id/platform', (req, res) => {
  const id = Number(req.params.id);
  const { platform } = req.body || {};
  if (!hasPlatform(platform)) return fail(res, 400, `Platform "${platform}" tidak dikenal`);
  const share = history.appendPlatform(id, platform);
  if (!share) return fail(res, 404, 'Catatan tidak ditemukan');
  res.json({ ok: true, share });
});

/* ----------------------------- grup facebook ------------------------------ */

router.get('/groups', (req, res) => {
  res.json({
    ok: true,
    groups: groups.listGroups({ category: req.query.category }),
    categories: groups.listCategories(),
  });
});

router.post('/groups', (req, res) => {
  const result = groups.createGroup(req.body || {});
  res.status(result.ok ? 201 : 400).json(result);
});

router.put('/groups/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, 'ID grup tidak valid');
  const result = groups.updateGroup(id, req.body || {});
  res.status(result.ok ? 200 : result.error === 'Grup tidak ditemukan' ? 404 : 400).json(result);
});

router.delete('/groups/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!groups.deleteGroup(id)) return fail(res, 404, 'Grup tidak ditemukan');
  res.json({ ok: true });
});

router.delete('/groups', (req, res) => {
  groups.clearGroups();
  logger.info('groups', 'Seluruh daftar grup dibersihkan');
  res.json({ ok: true });
});

router.post('/groups/import', (req, res) => {
  const result = groups.importGroups(req.body?.groups);
  res.status(result.ok ? 200 : 400).json(result);
});

/* -------------------------------- riwayat --------------------------------- */

router.get('/shares', (req, res) => {
  res.json({ ok: true, shares: history.listShares({ limit: req.query.limit }), stats: history.shareStats() });
});

router.get('/shares/:id', (req, res) => {
  const share = history.getShare(Number(req.params.id));
  if (!share) return fail(res, 404, 'Catatan tidak ditemukan');
  res.json({ ok: true, share });
});

router.delete('/shares/:id', (req, res) => {
  if (!history.deleteShare(Number(req.params.id))) return fail(res, 404, 'Catatan tidak ditemukan');
  res.json({ ok: true });
});

router.delete('/shares', (req, res) => {
  history.clearShares();
  logger.info('share', 'Seluruh riwayat dibersihkan');
  res.json({ ok: true });
});

/* ------------------------------- templates -------------------------------- */

router.get('/templates', (req, res) => {
  res.json({
    ok: true,
    templates: templates.listTemplates({ platform: req.query.platform }),
    variables: templates.TEMPLATE_VARIABLES,
    platforms: templates.TEMPLATE_PLATFORMS,
  });
});

router.post('/templates', ah(async (req, res) => {
  const result = templates.createTemplate(req.body || {});
  res.status(result.ok ? 201 : 400).json(result);
}));

router.put('/templates/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, 'ID template tidak valid');
  const result = templates.updateTemplate(id, req.body || {});
  res.status(result.ok ? 200 : result.error === 'Template tidak ditemukan' ? 404 : 400).json(result);
}));

router.delete('/templates/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, 'ID template tidak valid');
  const result = templates.deleteTemplate(id);
  res.status(result.ok ? 200 : result.error === 'Template tidak ditemukan' ? 404 : 400).json(result);
}));

router.post('/templates/preview', (req, res) => {
  const { body, platform, title, description, link } = req.body || {};
  const settings = getAllSettings();
  const source = body !== undefined ? body : templates.getDefaultTemplate(platform || 'all').body;
  const preview = renderTemplate(
    source,
    templateVars({
      title: title || 'Judul Siaran Contoh',
      description: description || 'Deskripsi singkat siaran Anda.',
      link: link || 'https://contoh.com/live/abc123',
      brand: settings.brand_name,
    })
  );
  res.json({ ok: true, preview, length: preview.length });
});

/* -------------------------------- settings -------------------------------- */

router.get('/settings', (req, res) => {
  res.json({ ok: true, settings: getAllSettings(), defaults: DEFAULT_SETTINGS });
});

router.put('/settings', ah(async (req, res) => {
  const incoming = req.body || {};
  const errors = [];
  const applied = {};

  for (const [key, value] of Object.entries(incoming)) {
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

  if (errors.length) return fail(res, 400, errors.join('; '));
  for (const [k, v] of Object.entries(applied)) setSetting(k, v);
  res.json({ ok: true, settings: getAllSettings() });
}));

/* ---------------------------------- 404 ----------------------------------- */

router.use((req, res) => fail(res, 404, `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`));

export default router;
export { PLATFORMS };
