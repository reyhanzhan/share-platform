import { useEffect, useMemo, useState } from 'react';
import { PlatformGlyph } from '../components/Icon.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Spinner,
  Textarea,
  Toggle,
  useToast,
} from '../components/ui.jsx';
import { api } from '../lib/api.js';

const PLATFORM_OPTIONS = [
  { value: 'all', label: 'Semua Platform (umum)' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
];

const EMPTY = { platform: 'all', name: '', body: '', is_default: false };

export default function Templates() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all-view');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [preview, setPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = async () => {
    try {
      const res = await api.templates();
      setData(res);
    } catch (err) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Pratinjau otomatis saat isi diubah
  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(async () => {
      try {
        const res = await api.previewTemplate({ body: form.body, platform: form.platform });
        setPreview(res.preview);
      } catch {
        setPreview('');
      }
    }, 250);
    return () => clearTimeout(t);
  }, [form.body, form.platform, editing]);

  const grouped = useMemo(() => {
    const list = data?.templates || [];
    const filtered = filter === 'all-view' ? list : list.filter((t) => t.platform === filter);
    const map = new Map();
    for (const t of filtered) {
      if (!map.has(t.platform)) map.set(t.platform, []);
      map.get(t.platform).push(t);
    }
    return [...map.entries()];
  }, [data, filter]);

  const openNew = () => {
    setForm({ ...EMPTY, platform: filter === 'all-view' ? 'all' : filter });
    setErrors({});
    setEditing({ mode: 'create' });
  };

  const openEdit = (t) => {
    setForm({ platform: t.platform, name: t.name, body: t.body, is_default: t.is_default });
    setErrors({});
    setEditing({ mode: 'edit', id: t.id });
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nama template wajib diisi';
    if (!form.body.trim()) e.body = 'Isi pesan wajib diisi';
    if (form.body.length > 4000) e.body = 'Maksimal 4000 karakter';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      if (editing.mode === 'create') {
        await api.createTemplate(form);
        toast.success('Template dibuat');
      } else {
        await api.updateTemplate(editing.id, form);
        toast.success('Template diperbarui');
      }
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const t = confirmDelete;
    setConfirmDelete(null);
    try {
      await api.deleteTemplate(t.id);
      toast.success('Template dihapus');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const insertVar = (key) => {
    setForm((f) => ({ ...f, body: `${f.body}{{${key}}}` }));
  };

  if (!data) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Memuat template…
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="page-templates">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <p className="text-sm font-medium">Template Pesan Pengumuman</p>
            <p className="text-xs text-dim mt-0.5 leading-relaxed">
              Ini format caption yang otomatis dipakai saat Anda membagikan link. Tiap platform bisa punya gaya sendiri —
              yang bertanda <Badge tone="success">Default</Badge> yang akan dipakai.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              data-testid="template-filter"
              options={[{ value: 'all-view', label: 'Tampilkan Semua' }, ...PLATFORM_OPTIONS]}
            />
            <Button variant="primary" icon="plus" onClick={openNew} data-testid="new-template">
              Template Baru
            </Button>
          </div>
        </div>
      </Card>

      {grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon="message"
            title="Belum ada template"
            message="Buat template pertama Anda untuk mengatur bunyi pesan pengumuman."
            action={
              <Button variant="primary" icon="plus" onClick={openNew}>
                Template Baru
              </Button>
            }
          />
        </Card>
      ) : (
        grouped.map(([platform, list]) => (
          <Card
            key={platform}
            title={PLATFORM_OPTIONS.find((o) => o.value === platform)?.label || platform}
            subtitle={`${list.length} template`}
          >
            <div className="space-y-2.5">
              {list.map((t) => (
                <div key={t.id} className="p-3 rounded-lg surface-2 border hairline" data-testid={`template-${t.id}`}>
                  <div className="flex items-start gap-2.5">
                    <span className="shrink-0 text-dim mt-0.5">
                      <PlatformGlyph id={platform} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium flex items-center gap-2">
                        {t.name}
                        {t.is_default && <Badge tone="success">Default</Badge>}
                      </p>
                      <pre className="text-[11px] text-dim whitespace-pre-wrap break-words mt-1.5 font-sans leading-relaxed line-clamp-4">{t.body}</pre>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Button size="sm" icon="settings" onClick={() => openEdit(t)} data-testid={`edit-template-${t.id}`}>
                        Ubah
                      </Button>
                      <Button size="sm" icon="trash" onClick={() => setConfirmDelete(t)} data-testid={`delete-template-${t.id}`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))
      )}

      {/* Editor */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        width="max-w-3xl"
        title={editing?.mode === 'create' ? 'Template Baru' : 'Ubah Template'}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Batal</Button>
            <Button variant="primary" icon="check" loading={saving} onClick={save} data-testid="save-template">
              Simpan
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <Field label="Nama Template" required error={errors.name}>
              <Input
                value={form.name}
                data-testid="template-name"
                placeholder="Contoh: Promo Weekend"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>

            <Field label="Untuk Platform" required>
              <Select value={form.platform} data-testid="template-platform" onChange={(e) => setForm({ ...form, platform: e.target.value })} options={PLATFORM_OPTIONS} />
            </Field>

            <Field label="Isi Pesan" required error={errors.body} help={`${form.body.length} / 4000 karakter`}>
              <Textarea rows={9} value={form.body} data-testid="template-body" onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </Field>

            <div>
              <p className="text-xs font-medium mb-1.5">Sisipkan variabel</p>
              <div className="flex flex-wrap gap-1.5">
                {(data.variables || []).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    title={v.label}
                    data-testid={`var-${v.key}`}
                    onClick={() => insertVar(v.key)}
                    className="px-2 py-1 rounded-md surface-3 text-[11px] font-mono hover:bg-brand-600 hover:text-white transition-colors"
                  >
                    {`{{${v.key}}}`}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs">
              <Toggle checked={form.is_default} onChange={(v) => setForm({ ...form, is_default: v })} label="Jadikan default" data-testid="template-default" />
              Jadikan template default untuk platform ini
            </label>
          </div>

          <div>
            <p className="text-xs font-medium mb-1.5">Pratinjau</p>
            <pre
              className="text-[12px] whitespace-pre-wrap break-words p-3 rounded-lg surface-2 border hairline font-sans leading-relaxed min-h-[16rem]"
              data-testid="template-preview"
            >
              {preview || 'Ketik isi pesan untuk melihat pratinjau…'}
            </pre>
            <p className="text-[11px] text-dim mt-2 leading-relaxed">
              Variabel diganti dengan data siaran sungguhan saat pesan dikirim.
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Hapus template?"
        message={`Template "${confirmDelete?.name || ''}" akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
