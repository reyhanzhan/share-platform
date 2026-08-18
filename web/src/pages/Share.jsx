import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App.jsx';
import Icon, { PlatformGlyph } from '../components/Icon.jsx';
import { Badge, Button, Card, ConfirmDialog, Field, Input, SharedBadge, Spinner, Textarea, Toggle, useToast } from '../components/ui.jsx';
import { REMOTE, api, copyAsync, copySync, watchTables } from '../lib/api.js';

const EMPTY = { link: '', title: '', description: '' };

export default function Share() {
  const { overview, refresh } = useApp();
  const toast = useToast();

  const [form, setForm] = useState(EMPTY);
  const [selected, setSelected] = useState([]);
  const [captions, setCaptions] = useState({});
  const [targets, setTargets] = useState([]);
  const [buildError, setBuildError] = useState('');
  const [done, setDone] = useState([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [recordId, setRecordId] = useState(null);
  const [building, setBuilding] = useState(false);
  const [editing, setEditing] = useState(null);

  const [groups, setGroups] = useState([]);
  const [includeGroups, setIncludeGroups] = useState(true);
  const [skipCategories, setSkipCategories] = useState([]);
  const initialised = useRef(false);

  /* Judul & deskripsi siap pakai — milik bersama, bukan per perangkat. */
  const [presets, setPresets] = useState([]);
  const [savingPreset, setSavingPreset] = useState(false);
  const [confirmDeletePreset, setConfirmDeletePreset] = useState(null);

  const platforms = overview?.platforms || [];
  const shareMode = overview?.settings?.share_mode || 'queue';

  useEffect(() => {
    if (initialised.current || !overview) return;
    initialised.current = true;
    setSelected(
      String(overview.settings.default_platforms || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    setIncludeGroups(overview.settings.include_fb_groups !== '0');
  }, [overview]);

  useEffect(() => {
    api
      .groups()
      .then((res) => setGroups(res.groups || []))
      .catch(() => setGroups([]));
  }, [overview?.groupCount]);

  const loadPresets = useCallback(() => {
    api
      .presets()
      .then((res) => setPresets(res.presets || []))
      .catch(() => setPresets([]));
  }, []);

  useEffect(() => {
    loadPresets();
    // Judul yang ditambahkan rekan langsung muncul di sini juga
    return watchTables(['presets'], loadPresets);
  }, [loadPresets]);

  /** Simpan judul & deskripsi yang sedang diketik supaya bisa dipakai semua orang. */
  const savePreset = async () => {
    setSavingPreset(true);
    try {
      await api.createPreset({ title: form.title, description: form.description, link: form.link });
      // Jangan menjanjikan "dipakai bersama" kalau Supabase belum aktif —
      // yang tersimpan saat itu memang cuma ada di browser ini.
      toast.success(
        REMOTE.enabled
          ? 'Judul disimpan — sekarang bisa dipakai siapa saja, di perangkat mana pun'
          : 'Judul disimpan di perangkat ini'
      );
      loadPresets();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPreset(false);
    }
  };

  const removePreset = async () => {
    const p = confirmDeletePreset;
    setConfirmDeletePreset(null);
    try {
      await api.deletePreset(p.id);
      toast.success('Judul dihapus dari daftar bersama');
      loadPresets();
    } catch (err) {
      toast.error(err.message);
    }
  };

  /** Judul yang sedang diketik sudah tersimpan atau belum. */
  const presetSaved = useMemo(
    () => presets.some((p) => p.title.trim().toLowerCase() === form.title.trim().toLowerCase()),
    [presets, form.title]
  );

  const linkValid = /^https?:\/\/[^\s]+\.[^\s]+/i.test(form.link.trim());
  const facebookPicked = selected.includes('facebook');

  const categories = useMemo(() => [...new Set(groups.map((g) => g.category))].sort(), [groups]);
  const activeGroups = useMemo(
    () => (facebookPicked && includeGroups ? groups.filter((g) => !skipCategories.includes(g.category)) : []),
    [groups, facebookPicked, includeGroups, skipCategories]
  );

  // Susun ulang caption & link berbagi tiap kali isian berubah
  useEffect(() => {
    if (!linkValid || selected.length === 0) {
      setTargets([]);
      setBuildError('');
      return;
    }
    let cancelled = false;
    setBuilding(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.buildShare({
          title: form.title,
          description: form.description,
          link: form.link.trim(),
          platforms: selected,
          captions,
        });
        if (cancelled) return;
        setTargets(res.targets);
        setBuildError('');
      } catch (err) {
        if (!cancelled) {
          setTargets([]);
          setBuildError(err.message);
        }
      } finally {
        if (!cancelled) setBuilding(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
      setBuilding(false);
    };
  }, [form.link, form.title, form.description, selected, captions, linkValid]);

  /**
   * Antrean sesungguhnya. Facebook dimekarkan jadi: beranda + tiap grup,
   * karena Facebook tidak punya cara memposting ke grup lewat link berbagi.
   */
  const steps = useMemo(() => {
    const out = [];
    for (const t of targets) {
      if (t.platform === 'facebook' && activeGroups.length > 0) {
        out.push({ ...t, key: 'facebook', kind: 'feed', label: 'Facebook · Beranda' });
        for (const g of activeGroups) {
          out.push({
            key: `group-${g.id}`,
            kind: 'group',
            platform: 'facebook',
            label: `Grup · ${g.name}`,
            name: g.name,
            color: '#1877F2',
            needsCopy: true,
            caption: t.caption,
            url: g.url,
            hint: `Kategori ${g.category} — caption disalin, tinggal tempel lalu Posting.`,
          });
        }
      } else {
        out.push({ ...t, key: t.platform, kind: 'platform', label: t.name });
      }
    }
    return out;
  }, [targets, activeGroups]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const resetQueueState = () => {
    setQueueIndex(0);
    setDone([]);
    setPopupBlocked(false);
  };

  const togglePlatform = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
    resetQueueState();
  };

  const toggleCategory = (cat) => {
    setSkipCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
    resetQueueState();
  };

  const record = useCallback(
    async (platform, caption) => {
      try {
        if (recordId) {
          await api.recordPlatform(recordId, platform);
        } else {
          const res = await api.recordShare({
            title: form.title,
            description: form.description,
            link: form.link.trim(),
            caption,
            platforms: [platform],
          });
          setRecordId(res.share.id);
        }
        refresh();
      } catch {
        /* riwayat gagal dicatat tidak boleh mengganggu proses berbagi */
      }
    },
    [recordId, form, refresh]
  );

  /**
   * Caption disalin SINKRON dulu, baru tab dibuka — supaya browser masih
   * menganggapnya satu aksi pengguna dan izin clipboard tidak dicabut.
   */
  const openStep = (s) => {
    if (s.needsCopy) copySync(s.caption);
    const w = window.open(s.url, '_blank');
    if (w) {
      try {
        w.opener = null;
      } catch {
        /* lintas-origin, browser sudah memutusnya */
      }
    }
    setDone((prev) => (prev.includes(s.key) ? prev : [...prev, s.key]));
    record(s.platform, s.caption);
    return !!w;
  };

  const shareNext = () => {
    const s = steps[queueIndex];
    if (!s) return;
    const opened = openStep(s);
    setQueueIndex((i) => i + 1);
    setPopupBlocked(!opened);
    if (!opened) {
      toast.error(`${s.label} diblokir browser. Izinkan pop-up untuk situs ini, lalu tekan lagi.`);
      return;
    }
    toast.success(
      s.kind === 'group'
        ? `Grup "${s.name}" dibuka — caption sudah disalin, tinggal tempel lalu Posting`
        : s.needsCopy
          ? `${s.name} dibuka — caption sudah disalin, tinggal tempel`
          : `${s.name} dibuka dengan pesan siap kirim`
    );
  };

  const shareAllAtOnce = () => {
    let opened = 0;
    let blocked = 0;
    for (const s of steps) {
      if (openStep(s)) opened += 1;
      else blocked += 1;
    }
    setQueueIndex(steps.length);
    setPopupBlocked(blocked > 0);
    if (blocked > 0) toast.warn(`${opened} tab terbuka, ${blocked} diblokir browser. Izinkan pop-up untuk situs ini.`);
    else toast.success(`${opened} tab terbuka sekaligus`);
  };

  const resetAll = () => {
    setForm(EMPTY);
    setCaptions({});
    setTargets([]);
    resetQueueState();
    setRecordId(null);
    setBuildError('');
    setEditing(null);
    toast.info('Form dikosongkan — siap untuk link berikutnya');
  };

  const nextStep = steps[queueIndex] || null;
  const allDone = steps.length > 0 && queueIndex >= steps.length;

  const buttonLabel = useMemo(() => {
    if (steps.length === 0) return 'Bagikan';
    if (shareMode === 'all') return `Bagikan ke Semua (${steps.length})`;
    if (allDone) return 'Semua Sudah Dibagikan';
    if (queueIndex === 0) return steps.length === 1 ? `Bagikan ke ${steps[0].label}` : `Bagikan ke Semua (${steps.length})`;
    return `Lanjut → ${nextStep.label}  (${queueIndex + 1}/${steps.length})`;
  }, [steps, queueIndex, allDone, nextStep, shareMode]);

  if (!overview) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Memuat…
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="page-share">
      {/* Langkah 1 — link */}
      <Card title="1 · Link Live Anda" subtitle="Tempel link siaran yang sudah berjalan di Facebook, Instagram, TikTok, YouTube, atau di mana pun">
        <div className="space-y-4">
          <Field label="Link Live" required error={form.link && !linkValid ? 'Link harus diawali http:// atau https://' : buildError || null}>
            <div className="flex gap-2">
              <Input
                data-testid="input-link"
                value={form.link}
                placeholder="https://www.facebook.com/namahalaman/videos/123456"
                onChange={(e) => setField('link', e.target.value)}
              />
              <Button
                icon="copy"
                disabled={!linkValid}
                data-testid="copy-link"
                onClick={async () => {
                  await copyAsync(form.link.trim());
                  toast.success('Link disalin');
                }}
              >
                Salin
              </Button>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Judul" help="Ditulis di bagian atas pesan. Boleh dikosongkan.">
              <Input
                data-testid="input-title"
                value={form.title}
                maxLength={140}
                placeholder="Contoh: Promo Spesial Jumat Berkah"
                onChange={(e) => setField('title', e.target.value)}
              />
            </Field>
            <Field label="Deskripsi" help="Keterangan tambahan di bawah judul. Boleh dikosongkan.">
              <Input
                data-testid="input-description"
                value={form.description}
                maxLength={500}
                placeholder="Diskon 50% khusus penonton live"
                onChange={(e) => setField('description', e.target.value)}
              />
            </Field>
          </div>

          {/*
            Judul & deskripsi tersimpan di server, bukan di browser masing-masing.
            Sekali seseorang menyimpannya, semua orang tinggal pilih — tidak perlu
            mengetik ulang di tiap perangkat.
          */}
          <div className="pt-1" data-testid="preset-section">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <p className="text-[13px] font-medium">Judul Tersimpan</p>
              <SharedBadge />
              <Button
                size="sm"
                icon="plus"
                className="ml-auto"
                loading={savingPreset}
                disabled={!form.title.trim() || presetSaved}
                onClick={savePreset}
                data-testid="save-preset"
              >
                {presetSaved ? 'Sudah Tersimpan' : 'Simpan Judul Ini'}
              </Button>
            </div>

            {presets.length === 0 ? (
              <p className="text-[12px] text-dim leading-relaxed">
                Belum ada. Ketik link live, judul & deskripsi di atas lalu tekan <strong>Simpan Judul Ini</strong> — setelah itu siapa
                pun yang membuka website ini, dari perangkat mana pun, tinggal memilihnya tanpa mengetik ulang.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2" data-testid="preset-list">
                {presets.map((p) => {
                  const active = p.title.trim().toLowerCase() === form.title.trim().toLowerCase();
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-stretch rounded-lg border overflow-hidden ${
                        active ? 'border-brand-500 bg-brand-500/10' : 'hairline surface-2'
                      }`}
                    >
                      <button
                        type="button"
                        className="px-2.5 py-2 text-left max-w-[240px] min-h-[38px]"
                        title={[p.title, p.description, p.link].filter(Boolean).join('\n')}
                        data-testid={`preset-${p.id}`}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            title: p.title,
                            description: p.description || '',
                            // Preset lama belum punya link — jangan hapus link yang sedang diketik.
                            link: p.link || f.link,
                          }))
                        }
                      >
                        <span className="block text-[12px] font-medium truncate">{p.title}</span>
                        {p.description && <span className="block text-[10px] text-dim truncate">{p.description}</span>}
                        {p.link && <span className="block text-[10px] text-brand-400 truncate">{p.link}</span>}
                      </button>
                      <button
                        type="button"
                        className="px-2 text-dim hover:text-red-500 border-l hairline"
                        aria-label={`Hapus judul ${p.title}`}
                        data-testid={`delete-preset-${p.id}`}
                        onClick={() => setConfirmDeletePreset(p)}
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Langkah 2 — platform */}
      <Card title="2 · Mau Dibagikan ke Mana?" subtitle="Centang tujuannya. Tidak perlu login atau API apa pun.">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {platforms.map((p) => {
            const on = selected.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                data-testid={`pick-${p.id}`}
                onClick={() => togglePlatform(p.id)}
                className={`text-left p-3 rounded-xl border transition-all ${
                  on ? 'border-brand-500 bg-brand-500/10' : 'hairline surface-2 hover:border-brand-500/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span style={{ color: p.color }}>
                    <PlatformGlyph id={p.id} size={20} />
                  </span>
                  <span className="text-[13px] font-medium flex-1">{p.name}</span>
                  <span className={`w-4 h-4 rounded grid place-items-center border ${on ? 'bg-brand-600 border-brand-600 text-white' : 'hairline'}`}>
                    {on && <Icon name="check" size={11} />}
                  </span>
                </div>
                <p className="text-[11px] text-dim mt-1.5 leading-snug">
                  {p.method === 'intent' ? 'Terbuka dengan isian siap' : 'Caption disalin, lalu tempel'}
                </p>
              </button>
            );
          })}
        </div>

        {selected.length === 0 && (
          <p className="text-xs text-amber-500 mt-3" data-testid="no-platform-warning">
            Pilih minimal satu platform tujuan.
          </p>
        )}

        {/* Grup Facebook */}
        {facebookPicked && (
          <div className="mt-4 p-3 rounded-xl border hairline surface-2" data-testid="fb-groups-panel">
            {groups.length === 0 ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <span className="shrink-0 text-dim mt-0.5">
                    <PlatformGlyph id="facebook" size={18} />
                  </span>
                  <p className="text-[12px] text-dim leading-relaxed">
                    Belum ada grup Facebook tersimpan. Tambahkan grup agar link live Anda bisa disebar ke grup, bukan cuma beranda.
                  </p>
                </div>
                <Link to="/grup" className="shrink-0 w-full sm:w-auto">
                  <Button size="sm" icon="plus" className="w-full sm:w-auto" data-testid="add-groups-cta">
                    Tambah Grup
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <label className="flex items-start gap-2.5">
                  <Toggle
                    checked={includeGroups}
                    onChange={(v) => {
                      setIncludeGroups(v);
                      resetQueueState();
                    }}
                    label="Sertakan grup Facebook"
                    data-testid="toggle-groups"
                  />
                  <span className="text-xs">
                    Sebar juga ke {activeGroups.length} grup Facebook
                    <span className="block text-dim text-[11px] mt-0.5">
                      Tiap grup dibuka bergantian dengan caption sudah tersalin — tinggal tempel lalu Posting.
                    </span>
                  </span>
                </label>

                {includeGroups && categories.length > 1 && (
                  <div className="mt-3 pl-[3.25rem]">
                    <p className="text-[11px] text-dim mb-1.5">Kategori yang ikut dikirim:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => {
                        const on = !skipCategories.includes(cat);
                        const n = groups.filter((g) => g.category === cat).length;
                        return (
                          <button
                            key={cat}
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            data-testid={`cat-${cat}`}
                            onClick={() => toggleCategory(cat)}
                            className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                              on ? 'bg-brand-600 border-brand-600 text-white' : 'hairline text-dim'
                            }`}
                          >
                            {cat} ({n})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Card>

      {/* Langkah 3 — satu tombol */}
      <Card
        title="3 · Bagikan"
        subtitle={steps.length > 0 ? `${done.length} dari ${steps.length} tujuan sudah dibagikan` : 'Isi link yang valid dan pilih platform untuk melanjutkan'}
        actions={
          steps.length > 0 && (
            <Button size="sm" icon="refresh" onClick={resetAll} data-testid="reset-share">
              Mulai Baru
            </Button>
          )
        }
      >
        {!linkValid ? (
          <div className="text-center py-8 px-4" data-testid="share-locked">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-full surface-3 text-dim mb-3">
              <Icon name="link" size={20} />
            </div>
            <p className="text-sm font-medium">Belum ada link</p>
            <p className="text-xs text-dim mt-1">Tempel link live Anda di langkah 1 untuk memunculkan tombol berbagi.</p>
          </div>
        ) : selected.length === 0 ? (
          <div className="text-center py-8 px-4">
            <p className="text-sm font-medium">Belum ada platform dipilih</p>
            <p className="text-xs text-dim mt-1">Centang tujuan di langkah 2.</p>
          </div>
        ) : building && steps.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-dim gap-2 text-sm">
            <Spinner /> Menyiapkan…
          </div>
        ) : (
          <div className="space-y-4" data-testid="share-targets">
            <div className="text-center">
              <Button
                variant={allDone ? 'success' : 'primary'}
                size="lg"
                icon={allDone ? 'check' : 'send'}
                className="w-full sm:w-auto sm:min-w-[24rem]"
                disabled={allDone && shareMode === 'queue'}
                onClick={shareMode === 'all' ? shareAllAtOnce : shareNext}
                data-testid="share-all"
              >
                {buttonLabel}
              </Button>

              {/* Kemajuan: titik bila sedikit, bilah bila banyak */}
              {steps.length <= 10 ? (
                <div className="flex items-center justify-center gap-1.5 mt-3 flex-wrap" data-testid="share-progress">
                  {steps.map((s, i) => (
                    <span
                      key={s.key}
                      title={s.label}
                      data-testid={`dot-${s.key}`}
                      data-state={done.includes(s.key) ? 'done' : i === queueIndex && shareMode === 'queue' ? 'next' : 'pending'}
                      className={`h-2 rounded-full transition-all ${
                        done.includes(s.key)
                          ? 'w-6 bg-emerald-500'
                          : i === queueIndex && shareMode === 'queue'
                            ? 'w-6 bg-brand-500'
                            : 'w-2 bg-ink-300 dark:bg-ink-700'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-3 max-w-md mx-auto" data-testid="share-progress">
                  <div className="h-2 rounded-full overflow-hidden bg-ink-200 dark:bg-ink-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.round((done.length / steps.length) * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-dim mt-1.5">
                    {done.length} / {steps.length} tujuan
                  </p>
                </div>
              )}

              {shareMode === 'queue' && !allDone && (
                <p className="text-[11px] text-dim mt-2">
                  {queueIndex === 0
                    ? 'Sekali tekan untuk mulai — tujuan dibuka bergantian agar caption tiap tujuan selalu tepat.'
                    : `Selesaikan di ${steps[queueIndex - 1]?.label}, lalu kembali ke sini dan tekan tombol di atas.`}
                </p>
              )}

              {allDone && (
                <div className="mt-2 flex items-center justify-center gap-3">
                  <p className="text-[11px] text-emerald-500">Semua tujuan sudah dibuka.</p>
                  <button type="button" onClick={resetQueueState} className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px] pr-3" data-testid="restart-queue">
                    Ulangi dari awal
                  </button>
                </div>
              )}

              {popupBlocked && (
                <div className="mt-3 text-left card border-amber-500/40 bg-amber-500/5 p-3 flex items-start gap-2.5" data-testid="popup-blocked">
                  <span className="text-amber-500 mt-0.5 shrink-0">
                    <Icon name="warn" size={15} />
                  </span>
                  <p className="text-[11px] leading-relaxed">
                    Browser memblokir tab baru. Klik ikon pop-up di ujung kanan address bar, pilih{' '}
                    <strong>“Selalu izinkan pop-up dari situs ini”</strong>, lalu tekan tombol di atas lagi.
                  </p>
                </div>
              )}
            </div>

            {/* Daftar tujuan */}
            <div className="space-y-2 pt-2 border-t hairline">
              {steps.map((s, i) => {
                const isDone = done.includes(s.key);
                const isNext = i === queueIndex && shareMode === 'queue';
                const isEditing = editing === s.key;
                const editableCaption = s.kind !== 'group';
                return (
                  <div
                    key={s.key}
                    data-testid={`target-${s.key}`}
                    className={`rounded-xl border p-3 transition-colors ${
                      isDone ? 'border-emerald-500/40 bg-emerald-500/5' : isNext ? 'border-brand-500/50 bg-brand-500/5' : 'hairline surface-2'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="shrink-0 mt-0.5" style={{ color: s.color }}>
                        <PlatformGlyph id={s.platform} size={s.kind === 'group' ? 16 : 20} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-semibold">{s.label}</span>
                          {isDone ? (
                            <Badge tone="success" data-testid={`done-${s.key}`}>
                              <Icon name="check" size={10} /> Sudah
                            </Badge>
                          ) : isNext ? (
                            <Badge tone="info" data-testid={`next-${s.key}`}>
                              Berikutnya
                            </Badge>
                          ) : (
                            <Badge tone="neutral">Menunggu</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-dim mt-1 leading-relaxed">{s.hint}</p>
                      </div>

                      <Button
                        size="sm"
                        icon="copy"
                        data-testid={`copy-${s.key}`}
                        title={`Salin caption ${s.label}`}
                        onClick={async () => {
                          await copyAsync(s.caption);
                          toast.success(`Caption ${s.label} disalin`);
                        }}
                      />
                    </div>

                    {s.kind !== 'group' && (
                      <div className="mt-2.5 pl-7">
                        {isEditing ? (
                          <Textarea
                            rows={5}
                            data-testid={`caption-edit-${s.key}`}
                            value={captions[s.platform] ?? s.caption}
                            onChange={(e) => setCaptions((cs) => ({ ...cs, [s.platform]: e.target.value }))}
                          />
                        ) : (
                          <pre className="text-[11px] whitespace-pre-wrap break-words p-2.5 rounded-lg surface border hairline font-sans leading-relaxed">
                            {s.caption}
                          </pre>
                        )}
                        <div className="flex items-center gap-3 mt-1.5">
                          {editableCaption && (
                            <button
                              type="button"
                              data-testid={`edit-caption-${s.key}`}
                              onClick={() => setEditing(isEditing ? null : s.key)}
                              className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px] pr-3"
                            >
                              {isEditing ? 'Selesai mengubah' : 'Ubah teks pesan'}
                            </button>
                          )}
                          {captions[s.platform] !== undefined && (
                            <button
                              type="button"
                              data-testid={`reset-caption-${s.key}`}
                              onClick={() =>
                                setCaptions((cs) => {
                                  const next = { ...cs };
                                  delete next[s.platform];
                                  return next;
                                })
                              }
                              className="text-[12px] text-dim hover:underline py-2 px-1 -my-1 min-h-[36px]"
                            >
                              Kembalikan semula
                            </button>
                          )}
                          <span className="text-[11px] text-dim ml-auto">{(captions[s.platform] ?? s.caption).length} karakter</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 pt-1">
              <Link to="/template" className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px]">
                Ubah format pesan
              </Link>
              <Link to="/grup" className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px]">
                Kelola grup Facebook
              </Link>
              <Link to="/pengaturan" className="text-[12px] text-dim hover:text-brand-500 hover:underline inline-flex items-center min-h-[36px] sm:ml-auto">
                {shareMode === 'queue' ? 'Buka semua tab sekaligus?' : 'Mode: semua sekaligus'}
              </Link>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={!!confirmDeletePreset}
        title="Hapus judul ini?"
        message={`"${confirmDeletePreset?.title || ''}" akan hilang dari daftar — untuk semua orang, di semua perangkat.`}
        confirmLabel="Ya, Hapus"
        onConfirm={removePreset}
        onCancel={() => setConfirmDeletePreset(null)}
      />
    </div>
  );
}
