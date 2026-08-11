import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App.jsx';
import Icon, { PlatformGlyph } from '../components/Icon.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Spinner,
  Textarea,
  useToast,
} from '../components/ui.jsx';
import { api, copyAsync } from '../lib/api.js';

const EMPTY = { name: '', category: '', url: '' };

export default function Groups() {
  const { refresh } = useApp();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [howOpen, setHowOpen] = useState(false);

  const load = async () => {
    try {
      setData(await api.groups());
    } catch (err) {
      toast.error(err.message);
      setData({ groups: [], categories: [] });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const g of data?.groups || []) {
      if (!map.has(g.category)) map.set(g.category, []);
      map.get(g.category).push(g);
    }
    return [...map.entries()];
  }, [data]);

  const add = async () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nama grup wajib diisi';
    if (!form.url.trim()) e.url = 'Link atau ID grup wajib diisi';
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    try {
      await api.createGroup(form);
      toast.success(`Grup "${form.name}" ditambahkan`);
      setForm({ ...EMPTY, category: form.category }); // pertahankan kategori agar cepat menambah berikutnya
      await load();
      await refresh();
    } catch (err) {
      setErrors({ url: err.message });
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await api.updateGroup(editing.id, { name: editing.name, category: editing.category, url: editing.url });
      toast.success('Grup diperbarui');
      setEditing(null);
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const g = confirmDelete;
    setConfirmDelete(null);
    try {
      await api.deleteGroup(g.id);
      toast.success('Grup dihapus');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const clearAll = async () => {
    setConfirmClear(false);
    try {
      await api.clearGroups();
      toast.success('Seluruh daftar grup dibersihkan');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const exportList = async () => {
    const payload = (data?.groups || []).map((g) => ({ name: g.name, category: g.category, url: g.url }));
    await copyAsync(JSON.stringify(payload));
    toast.success(`${payload.length} grup disalin — tempel di perangkat/host lain lewat tombol Impor`);
  };

  const runImport = async () => {
    let parsed;
    try {
      parsed = JSON.parse(importText);
      if (!Array.isArray(parsed)) throw new Error('bukan daftar');
    } catch {
      toast.error('Kode impor tidak valid. Tempel hasil dari tombol "Salin Daftar Grup".');
      return;
    }
    try {
      const res = await api.importGroups(parsed);
      toast.success(`${res.added} grup ditambahkan, ${res.skipped} dilewati karena sudah ada`);
      if (res.failed?.length) toast.warn(`${res.failed.length} gagal: ${res.failed[0]}`);
      setImportOpen(false);
      setImportText('');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (!data) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Memuat daftar grup…
      </div>
    );
  }

  const total = data.groups.length;

  return (
    <div className="space-y-5" data-testid="page-groups">
      <Card>
        <div className="flex items-start gap-3">
          <span className="shrink-0 mt-0.5" style={{ color: '#1877F2' }}>
            <PlatformGlyph id="facebook" size={20} />
          </span>
          <div className="text-[13px] leading-relaxed">
            <p className="font-medium">Kenapa grup perlu didaftarkan manual</p>
            <p className="text-dim mt-1">
              Facebook tidak menyediakan cara memposting ke grup lewat link berbagi — dialog bawaannya hanya memposting ke beranda Anda
              sendiri. Jadi caranya: simpan link grupnya di sini, lalu saat membagikan, tiap grup dibuka bergantian dengan{' '}
              <strong>caption sudah tersalin otomatis</strong>. Anda tinggal tempel lalu tekan Posting.
            </p>
          </div>
        </div>
      </Card>

      <Card
        title="Cara Mendapatkan Link Grup"
        subtitle="Facebook memberi dua bentuk link — keduanya bisa dipakai di sini"
        actions={
          <Button size="sm" icon="chevron" onClick={() => setHowOpen((o) => !o)} data-testid="toggle-how">
            {howOpen ? 'Sembunyikan' : 'Lihat Caranya'}
          </Button>
        }
      >
        {howOpen ? (
          <div className="grid gap-4 sm:grid-cols-2" data-testid="how-panel">
            <div className="p-3 rounded-xl surface-2 border hairline">
              <p className="text-[13px] font-semibold flex items-center gap-2">
                <Icon name="eye" size={14} /> Dari HP — tombol Bagikan
              </p>
              <ol className="text-[11px] text-dim mt-2 space-y-1 list-decimal list-inside leading-relaxed">
                <li>Buka grupnya di aplikasi Facebook</li>
                <li>Ketuk nama grup di bagian atas</li>
                <li>Ketuk <strong>Bagikan</strong> → <strong>Salin tautan</strong></li>
                <li>Tempel di kolom bawah ini</li>
              </ol>
              <code className="block mt-2 text-[10px] font-mono p-2 rounded surface break-all">
                facebook.com/share/g/1A2b3C4d5E/
              </code>
              <p className="text-[11px] text-emerald-500 mt-1.5">Bentuk pendek ini diterima.</p>
            </div>

            <div className="p-3 rounded-xl surface-2 border hairline">
              <p className="text-[13px] font-semibold flex items-center gap-2">
                <Icon name="link" size={14} /> Dari browser — address bar
              </p>
              <ol className="text-[11px] text-dim mt-2 space-y-1 list-decimal list-inside leading-relaxed">
                <li>Buka <strong>facebook.com</strong> di browser</li>
                <li>Masuk ke grupnya</li>
                <li>Salin alamat di kolom atas browser</li>
                <li>Tempel di kolom bawah ini</li>
              </ol>
              <code className="block mt-2 text-[10px] font-mono p-2 rounded surface break-all">
                facebook.com/groups/namagrup
              </code>
              <p className="text-[11px] text-emerald-500 mt-1.5">Bentuk ini paling jelas terbaca.</p>
            </div>

            <div className="sm:col-span-2 p-3 rounded-xl border border-amber-500/40 bg-amber-500/5">
              <p className="text-[11px] leading-relaxed">
                <strong>Yang tidak bisa dipakai:</strong> link berbagi <em>postingan</em> (
                <code className="font-mono">/share/p/…</code>), <em>video</em> (<code className="font-mono">/share/v/…</code>), atau{' '}
                <em>reel</em> (<code className="font-mono">/share/r/…</code>). Itu menunjuk ke satu konten, bukan ke grupnya. Pastikan
                Anda menekan Bagikan saat berada di halaman grup, bukan di sebuah postingan.
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-dim leading-relaxed">
            Tempel link apa adanya — baik <code className="font-mono text-[11px]">facebook.com/groups/namagrup</code> dari address bar,
            maupun <code className="font-mono text-[11px]">facebook.com/share/g/…</code> dari tombol Bagikan di HP. Keduanya bekerja.
          </p>
        )}
      </Card>

      <Card
        title="Tambah Grup"
        subtitle="Kelompokkan per kategori bisnis supaya bisa mengirim ke sebagian saja"
        actions={
          <Link to="/cari-grup">
            <Button size="sm" icon="search" data-testid="go-find-groups">
              Belum Punya Grup? Cari Dulu
            </Button>
          </Link>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Nama Grup" required error={errors.name}>
            <Input
              data-testid="group-name"
              value={form.name}
              placeholder="Jual Beli Jakarta"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Kategori" help="Kosongkan untuk masuk kategori Umum.">
            <Input
              data-testid="group-category"
              value={form.category}
              placeholder="Fashion"
              list="kategori-grup"
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
            <datalist id="kategori-grup">
              {(data.categories || []).map((c) => (
                <option key={c.category} value={c.category} />
              ))}
            </datalist>
          </Field>
          <Field
            label="Link atau ID Grup"
            required
            error={errors.url}
            help="Tempel apa adanya — dari address bar maupun tombol Bagikan, keduanya diterima."
          >
            <Input
              data-testid="group-url"
              value={form.url}
              placeholder="facebook.com/groups/… atau facebook.com/share/g/…"
              onChange={(e) => setForm({ ...form, url: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <Button variant="primary" icon="plus" loading={saving} onClick={add} data-testid="add-group">
            Tambah Grup
          </Button>
          {total > 0 && (
            <>
              <Button icon="copy" onClick={exportList} data-testid="export-groups">
                Salin Daftar Grup
              </Button>
              <Button icon="trash" onClick={() => setConfirmClear(true)} data-testid="clear-groups">
                Kosongkan
              </Button>
            </>
          )}
          <Button icon="plus" onClick={() => setImportOpen(true)} data-testid="open-import" className="ml-auto">
            Impor Daftar
          </Button>
        </div>
      </Card>

      {total === 0 ? (
        <Card>
          <EmptyState
            icon="plug"
            title="Belum ada grup tersimpan"
            message="Tambahkan grup Facebook tempat Anda biasa promosi. Setelah itu, tombol Bagikan akan menyusuri grup-grup ini satu per satu."
            action={
              <Link to="/cari-grup" className="inline-block">
                <Button icon="search" variant="primary" data-testid="empty-find-groups">
                  Cari Grup di Facebook
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        grouped.map(([category, list]) => (
          <Card key={category} title={category} subtitle={`${list.length} grup`}>
            <div className="space-y-2">
              {list.map((g) => (
                <div key={g.id} className="flex items-center gap-3 p-2.5 rounded-lg surface-2 border hairline" data-testid={`group-${g.id}`}>
                  <span className="shrink-0 text-dim">
                    <PlatformGlyph id="facebook" size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium truncate">{g.name}</p>
                    <a href={g.url} target="_blank" rel="noreferrer" className="text-[12px] text-brand-500 hover:underline break-all inline-block py-1">
                      {g.url}
                    </a>
                    {g.url.includes('/share/g/') && (
                      <span className="block text-[10px] text-dim mt-0.5">link berbagi pendek — tetap mengarah ke grup ini</span>
                    )}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" icon="settings" onClick={() => setEditing({ ...g })} data-testid={`edit-group-${g.id}`}>
                      Ubah
                    </Button>
                    <Button size="sm" icon="trash" onClick={() => setConfirmDelete(g)} data-testid={`delete-group-${g.id}`} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))
      )}

      {total > 0 && (
        <Card>
          <div className="flex items-center gap-3">
            <Badge tone="info">{total} grup siap</Badge>
            <p className="text-xs text-dim flex-1">Grup akan ikut dalam antrean saat Facebook dicentang di halaman Bagikan.</p>
            <Link to="/">
              <Button size="sm" variant="primary" icon="send" data-testid="go-share">
                Ke Halaman Bagikan
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Ubah grup */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Ubah Grup"
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Batal</Button>
            <Button variant="primary" icon="check" loading={saving} onClick={saveEdit} data-testid="save-group">
              Simpan
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Field label="Nama Grup" required>
              <Input data-testid="edit-group-name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="Kategori">
              <Input data-testid="edit-group-category" value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
            </Field>
            <Field label="Link Grup" required>
              <Input data-testid="edit-group-url" value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      {/* Impor */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Daftar Grup"
        footer={
          <>
            <Button onClick={() => setImportOpen(false)}>Batal</Button>
            <Button variant="primary" icon="check" onClick={runImport} data-testid="run-import">
              Impor
            </Button>
          </>
        }
      >
        <p className="text-xs text-dim mb-2 leading-relaxed">
          Tempel kode dari tombol <strong>Salin Daftar Grup</strong> di perangkat lain. Grup yang sudah ada tidak akan digandakan.
        </p>
        <Textarea rows={6} data-testid="import-text" value={importText} placeholder='[{"name":"…","category":"…","url":"…"}]' onChange={(e) => setImportText(e.target.value)} />
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Hapus grup ini?"
        message={`Grup "${confirmDelete?.name || ''}" akan dihapus dari daftar.`}
        confirmLabel="Ya, Hapus"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={confirmClear}
        title="Kosongkan seluruh daftar grup?"
        message={`Semua ${total} grup akan dihapus. Sebaiknya salin dulu daftarnya lewat tombol "Salin Daftar Grup".`}
        confirmLabel="Ya, Kosongkan"
        onConfirm={clearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
