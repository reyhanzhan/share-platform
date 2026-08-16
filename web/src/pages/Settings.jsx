import { useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import Icon, { PlatformGlyph } from '../components/Icon.jsx';
import { Button, Card, Field, Input, Select, Spinner, Toggle, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';

export default function Settings() {
  const { refresh, overview, theme, setTheme } = useApp();
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState({});

  const platforms = overview?.platforms || [];

  const load = async () => {
    try {
      const res = await api.settings();
      setSettings(res.settings);
      setDirty(false);
      setErrors({});
    } catch (err) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = (key, value) => {
    setSettings((s) => ({ ...s, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
    setDirty(true);
  };

  const selectedPlatforms = String(settings?.default_platforms || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const togglePlatform = (id) => {
    const next = selectedPlatforms.includes(id)
      ? selectedPlatforms.filter((p) => p !== id)
      : [...selectedPlatforms, id];
    set('default_platforms', next.join(','));
  };

  const validate = () => {
    const e = {};
    if (!String(settings.brand_name || '').trim()) e.brand_name = 'Nama brand tidak boleh kosong';
    if (selectedPlatforms.length === 0) e.default_platforms = 'Pilih minimal satu platform default';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) {
      toast.error('Ada isian yang belum benar — periksa kolom bertanda merah');
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateSettings({
        brand_name: settings.brand_name,
        default_platforms: settings.default_platforms,
        copy_on_share: settings.copy_on_share,
        share_mode: settings.share_mode,
      });
      setSettings(res.settings);
      setDirty(false);
      toast.success('Pengaturan disimpan');
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Memuat pengaturan…
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="page-settings">
      <Card title="Umum">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Brand" error={errors.brand_name} help="Tampil di menu samping, dan bisa diselipkan ke dalam pesan Anda.">
            <Input value={settings.brand_name} data-testid="set-brand" onChange={(e) => set('brand_name', e.target.value)} />
          </Field>
          <Field label="Tema Tampilan" help="Preferensi tersimpan di browser ini.">
            <Select
              value={theme}
              data-testid="set-theme"
              onChange={(e) => setTheme(e.target.value)}
              options={[
                { value: 'dark', label: 'Gelap' },
                { value: 'light', label: 'Terang' },
              ]}
            />
          </Field>
        </div>
      </Card>

      <Card title="Platform Default" subtitle="Yang otomatis tercentang saat Anda membuka halaman Bagikan">
        {errors.default_platforms && <p className="text-xs text-red-500 mb-3">{errors.default_platforms}</p>}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {platforms.map((p) => {
            const on = selectedPlatforms.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                data-testid={`default-${p.id}`}
                onClick={() => togglePlatform(p.id)}
                className={`text-left p-3 rounded-xl border transition-all ${
                  on ? 'border-brand-500 bg-brand-500/10' : 'hairline surface-2 hover:border-brand-500/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span style={{ color: p.color }}>
                    <PlatformGlyph id={p.id} size={18} />
                  </span>
                  <span className="text-[13px] font-medium flex-1">{p.name}</span>
                  <span className={`w-4 h-4 rounded grid place-items-center border ${on ? 'bg-brand-600 border-brand-600 text-white' : 'hairline'}`}>
                    {on && <Icon name="check" size={11} />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="Perilaku Berbagi">
        <Field
          label="Mode Tombol Bagikan"
          help={
            settings.share_mode === 'queue'
              ? 'Satu tombol yang mengantre: platform dibuka bergantian, jadi caption tiap platform selalu yang benar. Disarankan.'
              : 'Satu klik membuka semua tab sekaligus. Lebih cepat, tapi browser sering memblokir sebagian tab, dan clipboard hanya bisa memuat satu caption.'
          }
        >
          <Select
            value={settings.share_mode}
            data-testid="set-sharemode"
            onChange={(e) => set('share_mode', e.target.value)}
            options={[
              { value: 'queue', label: 'Satu per satu — bergantian (disarankan)' },
              { value: 'all', label: 'Semua sekaligus — buka semua tab' },
            ]}
          />
        </Field>

        <label className="flex items-start gap-3 mt-4">
          <Toggle
            checked={settings.copy_on_share === '1'}
            onChange={(v) => set('copy_on_share', v ? '1' : '0')}
            label="Salin caption otomatis"
            data-testid="set-copy"
          />
          <span className="text-xs">
            Salin caption otomatis saat membuka platform
            <span className="block text-dim text-[11px] mt-0.5">
              Wajib untuk Instagram, TikTok, dan Facebook karena ketiganya tidak menerima teks lewat link.
            </span>
          </span>
        </label>
      </Card>

      <Card title="Cara Kerja Tiap Platform">
        <div className="space-y-2.5">
          {platforms.map((p) => (
            <div key={p.id} className="flex items-start gap-2.5 p-2.5 rounded-lg surface-2" data-testid={`info-${p.id}`}>
              <span className="shrink-0 mt-0.5" style={{ color: p.color }}>
                <PlatformGlyph id={p.id} size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium">{p.name}</p>
                <p className="text-[11px] text-dim leading-relaxed">{p.hint}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/*
        Bilah ini dulunya melayang (fixed) di dasar layar. Masalahnya, bilah
        melayang menutupi apa pun yang kebetulan berada di belakangnya — di
        layar HP ia sempat menutupi tombol platform Instagram, dan letak
        tabrakannya berpindah-pindah tiap kali tinggi halaman berubah sedikit.
        Diletakkan mengikuti alur halaman, persoalan itu hilang seluruhnya.
      */}
      <div className="border-t hairline pt-4 flex items-center gap-3">
        <p className="text-xs text-dim flex-1">{dirty ? 'Ada perubahan yang belum disimpan.' : 'Semua perubahan tersimpan.'}</p>
        <Button onClick={load} disabled={!dirty} data-testid="reset-settings">
          Batalkan
        </Button>
        <Button variant="primary" icon="check" loading={saving} disabled={!dirty} onClick={save} data-testid="save-settings">
          Simpan Pengaturan
        </Button>
      </div>
    </div>
  );
}
