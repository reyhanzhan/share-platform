import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App.jsx';
import Icon, { PlatformGlyph } from '../components/Icon.jsx';
import { Badge, Button, Card, EmptyState, Field, Input, Spinner, useToast } from '../components/ui.jsx';
import { api, copyAsync } from '../lib/api.js';
/*
 * Kata kunci dirakit langsung dari logika inti (bukan lewat api yang async)
 * supaya tab pencarian bisa dibuka pada detik yang sama tombol ditekan —
 * browser memblokir tab baru bila dibuka setelah menunggu proses lain.
 */
import { buildGroupSearch } from '../lib/core.js';

const EMPTY_SAVE = { name: '', url: '' };

export default function FindGroups() {
  const { refresh } = useApp();
  const toast = useToast();

  const [catalog, setCatalog] = useState(null);
  const [history, setHistory] = useState([]);

  const [categoryId, setCategoryId] = useState('');
  const [location, setLocation] = useState('');
  const [keyword, setKeyword] = useState('');
  const [showAllVariants, setShowAllVariants] = useState(false);

  const [saveForm, setSaveForm] = useState(EMPTY_SAVE);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadHistory = async () => {
    try {
      const res = await api.groupSearches();
      setHistory(res.searches || []);
    } catch {
      setHistory([]);
    }
  };

  useEffect(() => {
    api
      .searchCatalog()
      .then(setCatalog)
      .catch((err) => {
        toast.error(err.message);
        setCatalog({ categories: [], locations: [], popularLocations: [] });
      });
    loadHistory();
  }, []);

  const category = useMemo(
    () => (catalog?.categories || []).find((c) => c.id === categoryId) || null,
    [catalog, categoryId]
  );

  const plan = useMemo(
    () => buildGroupSearch({ category: category?.keyword || '', location, keyword }),
    [category, location, keyword]
  );

  const openSearch = (url, query) => {
    const w = window.open(url, '_blank');
    if (w) {
      try {
        w.opener = null;
      } catch {
        /* lintas-origin, browser sudah memutusnya */
      }
      toast.success(`Pencarian "${query}" dibuka di tab baru`);
    } else {
      toast.error('Browser memblokir tab baru. Izinkan pop-up untuk situs ini, lalu tekan lagi.');
    }
    /* Riwayat tetap dicatat walau tab diblokir — kata kuncinya sudah terlanjur
       dirakit, dan pengguna butuh itu untuk mencoba lagi. */
    api
      .recordGroupSearch({
        query,
        category: category?.keyword || '',
        categoryLabel: category?.label || '',
        location,
        keyword,
      })
      .then(loadHistory)
      .catch(() => {
        /* riwayat gagal dicatat tidak boleh mengganggu pencarian */
      });
  };

  const repeatSearch = (entry) => {
    const found = (catalog?.categories || []).find((c) => c.keyword === entry.category);
    setCategoryId(found ? found.id : '');
    setLocation(entry.location || '');
    setKeyword(entry.keyword || '');
    openSearch(`https://www.facebook.com/search/groups/?q=${encodeURIComponent(entry.query)}`, entry.query);
  };

  const clearHistory = async () => {
    try {
      await api.clearGroupSearches();
      setHistory([]);
      toast.info('Riwayat pencarian dikosongkan');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const resetFilter = () => {
    setCategoryId('');
    setLocation('');
    setKeyword('');
  };

  const saveGroup = async () => {
    if (!saveForm.name.trim() || !saveForm.url.trim()) {
      setSaveError('Nama dan link grup wajib diisi');
      return;
    }
    setSaving(true);
    try {
      await api.createGroup({
        name: saveForm.name,
        category: category?.label || 'Umum',
        url: saveForm.url,
      });
      toast.success(`Grup "${saveForm.name}" tersimpan di kategori ${category?.label || 'Umum'}`);
      setSaveForm(EMPTY_SAVE);
      setSaveError('');
      await refresh();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!catalog) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Menyiapkan pilihan filter…
      </div>
    );
  }

  const variants = plan.ok ? plan.variants : [];
  const extraVariants = variants.slice(1);

  return (
    <div className="space-y-5" data-testid="page-find-groups">
      <Card>
        <div className="flex items-start gap-3">
          <span className="shrink-0 mt-0.5" style={{ color: '#1877F2' }}>
            <PlatformGlyph id="facebook" size={20} />
          </span>
          <div className="text-[13px] leading-relaxed">
            <p className="font-medium">Cara menu ini bekerja</p>
            <p className="text-dim mt-1">
              Facebook tidak mengizinkan aplikasi luar membaca hasil pencariannya. Jadi yang dilakukan di sini:{' '}
              <strong>kata kuncinya dirakit</strong> dari kategori dan lokasi yang Anda pilih, lalu halaman pencarian grup milik
              Facebook dibuka dengan kata kunci itu. Hasilnya muncul di Facebook seperti biasa — Anda tinggal salin link grup yang
              cocok, lalu simpan lewat kolom di bagian bawah halaman ini.
            </p>
          </div>
        </div>
      </Card>

      {/* Langkah 1 — kategori */}
      <Card
        title="1 · Kategori Grup"
        subtitle="Pilih satu bidang. Ketuk sekali lagi untuk membatalkan pilihan."
        actions={
          (categoryId || location || keyword) && (
            <Button size="sm" icon="refresh" onClick={resetFilter} data-testid="reset-filter">
              Kosongkan Filter
            </Button>
          )
        }
      >
        <div className="flex flex-wrap gap-2">
          {catalog.categories.map((c) => {
            const on = c.id === categoryId;
            return (
              <button
                key={c.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                data-testid={`kategori-${c.id}`}
                onClick={() => setCategoryId(on ? '' : c.id)}
                className={`px-3 py-2 rounded-lg text-[12px] border transition-colors min-h-[38px] ${
                  on ? 'bg-brand-600 border-brand-600 text-white font-medium' : 'hairline surface-2 text-dim hover:border-brand-500/40'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <Field label="Kata Kunci Tambahan" help="Boleh dikosongkan. Contoh: preloved, grosir, murah.">
            <Input
              data-testid="input-keyword"
              value={keyword}
              maxLength={60}
              placeholder="preloved"
              onChange={(e) => setKeyword(e.target.value)}
            />
          </Field>
        </div>
      </Card>

      {/* Langkah 2 — lokasi */}
      <Card title="2 · Lokasi" subtitle="Nama kota atau provinsi ikut disisipkan ke kata kunci — itu cara grup lokal ditemukan di Facebook">
        {catalog.nationalLocation && (
          <div className="mb-3 pb-3 border-b hairline">
            <button
              type="button"
              role="checkbox"
              aria-checked={location.trim().toLowerCase() === catalog.nationalLocation.value.toLowerCase()}
              data-testid="lokasi-nasional"
              onClick={() =>
                setLocation(
                  location.trim().toLowerCase() === catalog.nationalLocation.value.toLowerCase() ? '' : catalog.nationalLocation.value
                )
              }
              className={`px-3 py-2 rounded-lg text-[12px] border transition-colors min-h-[38px] inline-flex items-center gap-1.5 ${
                location.trim().toLowerCase() === catalog.nationalLocation.value.toLowerCase()
                  ? 'bg-brand-600 border-brand-600 text-white font-medium'
                  : 'hairline surface-2 text-dim hover:border-brand-500/40'
              }`}
            >
              <Icon name="broadcast" size={12} />
              {catalog.nationalLocation.label}
            </button>
            <p className="text-[11px] text-dim mt-2 leading-relaxed">
              Untuk grup berskala nasional yang menamai dirinya “… Indonesia”. Kalau ingin benar-benar tanpa batasan wilayah, biarkan
              seluruh pilihan lokasi kosong.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {catalog.popularLocations.map((kota) => {
            const on = kota.toLowerCase() === location.trim().toLowerCase();
            return (
              <button
                key={kota}
                type="button"
                role="checkbox"
                aria-checked={on}
                data-testid={`lokasi-${kota}`}
                onClick={() => setLocation(on ? '' : kota)}
                className={`px-3 py-2 rounded-lg text-[12px] border transition-colors min-h-[38px] inline-flex items-center gap-1.5 ${
                  on ? 'bg-brand-600 border-brand-600 text-white font-medium' : 'hairline surface-2 text-dim hover:border-brand-500/40'
                }`}
              >
                <Icon name="pin" size={12} />
                {kota}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <Field label="Lokasi Lain" help="Ketik sendiri bila kota Anda tidak ada di daftar atas. Kosongkan untuk mencari tanpa batasan lokasi.">
            <Input
              data-testid="input-location"
              value={location}
              maxLength={60}
              list="daftar-lokasi"
              placeholder="Sidoarjo"
              onChange={(e) => setLocation(e.target.value)}
            />
            <datalist id="daftar-lokasi">
              {catalog.locations.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </Field>
        </div>
      </Card>

      {/* Langkah 3 — cari */}
      <Card title="3 · Cari di Facebook" subtitle="Kata kunci di bawah ini yang akan dikirim ke kolom pencarian Facebook">
        {!plan.ok ? (
          <EmptyState
            icon="search"
            title="Filter masih kosong"
            message={plan.error}
          />
        ) : (
          <div className="space-y-4" data-testid="search-ready">
            <div className="p-3 rounded-xl surface-2 border hairline">
              <p className="text-[11px] text-dim mb-1.5">Kata kunci yang dipakai:</p>
              <code className="block text-[13px] font-mono break-words" data-testid="search-query">
                {plan.query}
              </code>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {category && <Badge tone="info">{category.label}</Badge>}
                {keyword.trim() && <Badge tone="neutral">{keyword.trim()}</Badge>}
                {location.trim() && (
                  <Badge tone="neutral">
                    <Icon name="pin" size={10} /> {location.trim()}
                  </Badge>
                )}
              </div>
            </div>

            <div className="text-center">
              <Button
                variant="primary"
                size="lg"
                icon="search"
                className="w-full sm:w-auto sm:min-w-[22rem]"
                onClick={() => openSearch(plan.url, plan.query)}
                data-testid="run-search"
              >
                Cari Grup di Facebook
              </Button>
              <p className="text-[11px] text-dim mt-2">
                Terbuka di tab baru. Anda harus sudah login Facebook di browser ini agar hasilnya tampil.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 justify-center pt-1">
              <Button
                size="sm"
                icon="copy"
                data-testid="copy-search-url"
                onClick={async () => {
                  await copyAsync(plan.url);
                  toast.success('Link pencarian disalin');
                }}
              >
                Salin Link Pencarian
              </Button>
              {extraVariants.length > 0 && (
                <Button size="sm" icon="chevron" onClick={() => setShowAllVariants((v) => !v)} data-testid="toggle-variants">
                  {showAllVariants ? 'Sembunyikan Variasi' : `Variasi Kata Kunci (${extraVariants.length})`}
                </Button>
              )}
            </div>

            {showAllVariants && extraVariants.length > 0 && (
              <div className="space-y-2 pt-2 border-t hairline" data-testid="variants-panel">
                <p className="text-[11px] text-dim leading-relaxed">
                  Grup yang sama sering dinamai berbeda-beda. Bila hasil pertama kurang banyak, coba variasi berikut.
                </p>
                {extraVariants.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-3 p-2.5 rounded-lg surface-2 border hairline"
                    data-testid={`variant-${v.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium truncate">{v.query}</p>
                      <p className="text-[11px] text-dim">{v.label}</p>
                    </div>
                    <Button size="sm" icon="search" onClick={() => openSearch(v.url, v.query)} data-testid={`open-variant-${v.id}`}>
                      Buka
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Langkah 4 — simpan hasil */}
      <Card
        title="4 · Simpan Grup yang Cocok"
        subtitle={
          category
            ? `Tersimpan ke kategori "${category.label}" — sama seperti menambah dari menu Grup Facebook`
            : 'Tanpa kategori terpilih, grup masuk ke kategori Umum'
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama Grup" required>
            <Input
              data-testid="save-group-name"
              value={saveForm.name}
              placeholder="Jual Beli Bandung Raya"
              onChange={(e) => setSaveForm({ ...saveForm, name: e.target.value })}
            />
          </Field>
          <Field
            label="Link Grup"
            required
            error={saveError}
            help="Salin dari address bar setelah membuka grupnya, atau lewat tombol Bagikan → Salin tautan."
          >
            <Input
              data-testid="save-group-url"
              value={saveForm.url}
              placeholder="facebook.com/groups/…"
              onChange={(e) => setSaveForm({ ...saveForm, url: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <Button variant="primary" icon="plus" loading={saving} onClick={saveGroup} data-testid="save-found-group">
            Simpan ke Daftar Grup
          </Button>
          <Link to="/grup" className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px]">
            Lihat semua grup tersimpan
          </Link>
        </div>
      </Card>

      {/* Riwayat pencarian */}
      {history.length > 0 && (
        <Card
          title="Pencarian Terakhir"
          subtitle="Ketuk untuk mengulang pencarian yang sama"
          actions={
            <Button size="sm" icon="trash" onClick={clearHistory} data-testid="clear-search-history">
              Kosongkan
            </Button>
          }
        >
          <div className="flex flex-wrap gap-2" data-testid="search-history">
            {history.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => repeatSearch(h)}
                data-testid={`history-${h.id}`}
                className="px-3 py-2 rounded-lg text-[12px] border hairline surface-2 text-dim hover:border-brand-500/40 min-h-[38px] inline-flex items-center gap-1.5"
              >
                <Icon name="history" size={12} />
                {h.query}
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
