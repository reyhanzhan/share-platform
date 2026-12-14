import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { executeStore } from '../server/store.js';
import handler from '../api/store.js';

test('Neon schema and shared storage CRUD with PostgreSQL', async () => {
  const db = new PGlite();
  try {
    const schema = await readFile(new URL('../neon/schema.sql', import.meta.url), 'utf8');
    await db.exec(schema);
    await db.exec(schema);
    const adapter = { async query(...args) {
      const r = await db.query(...args);
      return { ...r, rowCount: r.affectedRows };
    }};
    const call = body => executeStore(adapter, body);
    assert.equal((await call({ action: 'list', table: 'templates' })).length, 5);
    const group = await call({ action: 'insert', table: 'groups', row: { name: "O'Reilly", category: 'Umum', url: 'https://facebook.com/groups/123' }});
    assert.equal(group.name, "O'Reilly");
    assert.equal((await call({ action: 'update', table: 'groups', id: group.id, patch: { name: 'Updated' }})).name, 'Updated');
    await assert.rejects(call({ action: 'insert', table: 'groups', row: { name: 'Duplicate', url: group.url }}), { code: '23505' });
    const share = await call({ action: 'insert', table: 'shares', row: { link: 'https://example.com', platforms: ['facebook'] }});
    assert.deepEqual(share.platforms, ['facebook']);
    assert.deepEqual((await call({ action: 'update', table: 'shares', id: share.id, patch: { platforms: ['facebook', 'whatsapp'] }})).platforms, ['facebook', 'whatsapp']);
    await call({ action: 'updateWhere', table: 'templates', match: { platform: 'all' }, patch: { is_default: false }});
    assert.equal((await call({ action: 'list', table: 'templates' }))[0].is_default, false);
    await call({ action: 'saveSettings', patch: { brand_name: 'First' }});
    await call({ action: 'saveSettings', patch: { brand_name: 'Second' }});
    assert.equal((await call({ action: 'settings' })).brand_name, 'Second');
    const preset = await call({ action: 'insert', table: 'presets', row: { title: 'Live' }});
    assert.equal(preset.link, '');
    await call({ action: 'insert', table: 'searches', row: { query: 'Jakarta' }});
    assert.equal((await call({ action: 'list', table: 'searches', order: 'created_at', ascending: false, limit: 1 })).length, 1);
    for (const body of [
      { action: 'list', table: 'groups; DROP TABLE groups' },
      { action: 'list', table: 'groups', order: 'id; DROP TABLE groups' },
      { action: 'list', table: 'groups', limit: -1 },
      { action: 'insert', table: 'groups', row: { id: 4 } },
      { action: 'updateWhere', table: 'groups', match: {}, patch: { name: 'bad' } },
      { action: 'remove', table: 'groups', id: '1 OR TRUE' },
    ]) await assert.rejects(call(body), { status: 400 });
    assert.equal(await call({ action: 'remove', table: 'groups', id: group.id }), true);
    assert.equal(await call({ action: 'remove', table: 'groups', id: group.id }), false);
    await call({ action: 'clear', table: 'shares' });
    assert.deepEqual(await call({ action: 'list', table: 'shares' }), []);
  } finally { await db.close(); }
});

test('HTTP handler fails closed when server configuration is missing', async () => {
  const saved = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const res = { setHeader() {}, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; } };
  try {
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(res.code, 405);
    await handler({ method: 'POST', headers: { 'content-type': 'text/plain' } }, res);
    assert.equal(res.code, 415);
    await handler({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { action: 'settings' } }, res);
    assert.equal(res.code, 503);
  } finally { if (saved !== undefined) process.env.DATABASE_URL = saved; }
});
