// This app intentionally has shared public data, matching its original Supabase policies.
// Only these tables and columns are exposed; all values are parameterized.
const columns = {
  groups: ['name', 'category', 'url'],
  presets: ['title', 'description', 'link'],
  templates: ['platform', 'name', 'body', 'is_default'],
  shares: ['title', 'description', 'link', 'caption', 'platforms', 'created_at'],
  searches: ['query', 'category', 'category_label', 'location', 'keyword', 'created_at'],
};
const bad = () => { throw Object.assign(new Error('Permintaan data tidak valid.'), { status: 400 }); };
const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
const quote = (v) => `"${v}"`;
const idValue = (v) => /^\d+$/.test(String(v)) && BigInt(v) > 0n ? String(v) : bad();
function fields(table, value) {
  if (!object(value) || !Object.keys(value).length) bad();
  return Object.entries(value).map(([key, v]) => {
    if (!columns[table].includes(key)) bad();
    if (key === 'platforms') {
      if (!Array.isArray(v) || v.some(p => typeof p !== 'string')) bad();
      return [key, JSON.stringify(v)];
    }
    if (key === 'is_default' ? typeof v !== 'boolean' : typeof v !== 'string') bad();
    if (typeof v === 'string' && v.length > 20000) bad();
    return [key, v];
  });
}
export async function executeStore(db, body) {
  if (!object(body)) bad();
  const { action, table } = body;
  if (action === 'settings') {
    const { rows } = await db.query('SELECT key, value FROM public.settings');
    return Object.fromEntries(rows.map(r => [r.key, r.value]));
  }
  if (action === 'saveSettings') {
    if (!object(body.patch)) bad();
    const entries = Object.entries(body.patch);
    if (entries.length > 100 || entries.some(([k,v]) => k.length > 100 || typeof v !== 'string' || v.length > 20000)) bad();
    if (!entries.length) return null;
    const values = entries.flat();
    await db.query(`INSERT INTO public.settings (key,value) VALUES ${entries.map((_,i)=>`($${2*i+1},$${2*i+2})`).join(',')} ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, values);
    return null;
  }
  if (!Object.hasOwn(columns, table)) bad();
  const target = `public.${quote(table)}`;
  if (action === 'list') {
    const order = body.order ?? 'id';
    if (!['id', 'created_at', ...columns[table]].includes(order)) bad();
    if (body.ascending !== undefined && typeof body.ascending !== 'boolean') bad();
    if (body.limit !== undefined && (!Number.isSafeInteger(body.limit) || body.limit < 1)) bad();
    const { rows } = await db.query(`SELECT * FROM ${target} ORDER BY ${quote(order)} ${body.ascending === false ? 'DESC' : 'ASC'}${body.limit ? ' LIMIT $1' : ''}`, body.limit ? [body.limit] : []);
    return rows;
  }
  if (action === 'insert') {
    const entries = fields(table, body.row);
    const { rows } = await db.query(`INSERT INTO ${target} (${entries.map(([k])=>quote(k)).join(',')}) VALUES (${entries.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`, entries.map(([,v])=>v));
    return rows[0];
  }
  if (action === 'update' || action === 'updateWhere') {
    const entries = fields(table, body.patch);
    const match = action === 'update' ? [['id', idValue(body.id)]] : fields(table, body.match);
    const values = [...entries, ...match].map(([,v])=>v);
    const sets = entries.map(([k],i)=>`${quote(k)}=$${i+1}`);
    if (['groups', 'presets', 'templates'].includes(table)) sets.push('updated_at=now()');
    const where = match.map(([k],i)=>`${quote(k)}=$${entries.length+i+1}`).join(' AND ');
    const { rows } = await db.query(`UPDATE ${target} SET ${sets.join(',')} WHERE ${where} RETURNING *`, values);
    return action === 'update' ? rows[0] ?? null : null;
  }
  if (action === 'remove') {
    const { rowCount } = await db.query(`DELETE FROM ${target} WHERE id=$1`, [idValue(body.id)]);
    return rowCount > 0;
  }
  if (action === 'clear') { await db.query(`DELETE FROM ${target}`); return null; }
  bad();
}
