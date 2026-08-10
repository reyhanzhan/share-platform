const BASE = '/api';

async function req(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error(`Tidak bisa menghubungi server. Pastikan backend berjalan. [${err.message}]`);
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Respons server tidak valid (HTTP ${res.status})`);
  }

  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => req('/health'),
  overview: () => req('/overview'),
  platforms: () => req('/platforms'),

  buildShare: (payload) => req('/share/build', { method: 'POST', body: payload }),
  caption: (payload) => req('/share/caption', { method: 'POST', body: payload }),
  recordShare: (payload) => req('/share/record', { method: 'POST', body: payload }),
  recordPlatform: (id, platform) => req(`/share/record/${id}/platform`, { method: 'POST', body: { platform } }),

  groups: (category) => req(`/groups${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  createGroup: (payload) => req('/groups', { method: 'POST', body: payload }),
  updateGroup: (id, payload) => req(`/groups/${id}`, { method: 'PUT', body: payload }),
  deleteGroup: (id) => req(`/groups/${id}`, { method: 'DELETE' }),
  clearGroups: () => req('/groups', { method: 'DELETE' }),
  importGroups: (groups) => req('/groups/import', { method: 'POST', body: { groups } }),

  shares: (limit = 100) => req(`/shares?limit=${limit}`),
  share: (id) => req(`/shares/${id}`),
  deleteShare: (id) => req(`/shares/${id}`, { method: 'DELETE' }),
  clearShares: () => req('/shares', { method: 'DELETE' }),

  templates: (platform) => req(`/templates${platform ? `?platform=${encodeURIComponent(platform)}` : ''}`),
  createTemplate: (payload) => req('/templates', { method: 'POST', body: payload }),
  updateTemplate: (id, payload) => req(`/templates/${id}`, { method: 'PUT', body: payload }),
  deleteTemplate: (id) => req(`/templates/${id}`, { method: 'DELETE' }),
  previewTemplate: (payload) => req('/templates/preview', { method: 'POST', body: payload }),

  settings: () => req('/settings'),
  updateSettings: (payload) => req('/settings', { method: 'PUT', body: payload }),
};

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
