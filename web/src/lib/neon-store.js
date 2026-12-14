/** Database credentials live only in the server environment. */
async function call(action, args = {}) {
  let response;
  try {
    response = await fetch('/api/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...args }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error('Server data terlalu lama merespons. Periksa status layanan Neon, lalu coba lagi.');
    }
    throw new Error('API data tidak dapat dijangkau. Periksa deployment Vercel dan pastikan fungsi /api/store tersedia.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new Error('Layanan data belum tersedia pada deployment ini.'); }
  if (!response.ok) throw new Error(result.error || 'Gagal mengakses server data.');
  return result.data;
}
export const neonStore = {
  list: (table, options = {}) => call('list', { table, ...options }),
  insert: (table, row) => call('insert', { table, row }),
  update: (table, id, patch) => call('update', { table, id, patch }),
  updateWhere: (table, match, patch) => call('updateWhere', { table, match, patch }),
  remove: (table, id) => call('remove', { table, id }),
  clear: (table) => call('clear', { table }),
  settings: () => call('settings'),
  saveSettings: (patch) => call('saveSettings', { patch }),
  // No background polling: allows Neon to suspend when nobody is using it.
  watch(tables, onChange) {
    const refresh = () => { if (!document.hidden) onChange(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  },
};
