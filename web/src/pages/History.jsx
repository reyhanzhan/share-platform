import { useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import Icon, { PlatformGlyph } from '../components/Icon.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Spinner,
  formatDateTime,
  useToast,
} from '../components/ui.jsx';
import { api, copyAsync, watchTables } from '../lib/api.js';

export default function History() {
  const { refresh } = useApp();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = async () => {
    try {
      const res = await api.shares(200);
      setData(res);
    } catch (err) {
      toast.error(err.message);
      setData({ shares: [], stats: { total: 0, today: 0, perPlatform: {} } });
    }
  };

  useEffect(() => {
    load();
    // Riwayat dipakai bersama — catatan rekan ikut muncul di sini
    return watchTables(['shares'], load);
  }, []);

  const remove = async () => {
    const s = confirmDelete;
    setConfirmDelete(null);
    try {
      await api.deleteShare(s.id);
      toast.success('Catatan dihapus');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const clearAll = async () => {
    setConfirmClear(false);
    try {
      await api.clearShares();
      toast.success('Seluruh riwayat dibersihkan');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (!data) {
    return (
      <div className="flex items-center justify-center py-24 text-dim gap-2 text-sm">
        <Spinner /> Memuat riwayat…
      </div>
    );
  }

  const { shares, stats } = data;

  return (
    <div className="space-y-5" data-testid="page-history">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Dibagikan" value={stats.total} icon="send" />
        <StatCard label="Hari Ini" value={stats.today} icon="history" />
        <StatCard
          label="Platform Terbanyak"
          value={topPlatform(stats.perPlatform)}
          icon="broadcast"
        />
      </div>

      <Card
        title={`${shares.length} Catatan`}
        subtitle="Link tetap Anda tempel manual tiap kali — ini hanya catatan apa yang pernah dibagikan"
        actions={
          <>
            <Button size="sm" icon="refresh" onClick={load} data-testid="reload-history">
              Muat Ulang
            </Button>
            {shares.length > 0 && (
              <Button size="sm" icon="trash" onClick={() => setConfirmClear(true)} data-testid="clear-history">
                Bersihkan
              </Button>
            )}
          </>
        }
        bodyClass={shares.length ? 'p-0' : 'p-4'}
      >
        {shares.length === 0 ? (
          <EmptyState
            icon="history"
            title="Belum ada riwayat"
            message="Setiap link yang Anda bagikan akan tercatat di sini beserta platform tujuannya."
          />
        ) : (
          <ul>
            {shares.map((s) => (
              <li key={s.id} className="border-b hairline last:border-0" data-testid={`history-row-${s.id}`}>
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium truncate">{s.title || '(tanpa judul)'}</p>
                    <a
                      href={s.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[12px] text-brand-500 hover:underline inline-flex items-center min-h-[36px] break-all"
                    >
                      {s.link}
                    </a>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      {s.platforms.length === 0 ? (
                        <span className="text-[11px] text-dim">belum ada platform</span>
                      ) : (
                        s.platforms.map((p) => (
                          <Badge key={p} tone="success" className="capitalize">
                            <PlatformGlyph id={p} size={10} /> {p}
                          </Badge>
                        ))
                      )}
                      <span className="text-[11px] text-dim ml-1">{formatDateTime(s.created_at)}</span>
                    </div>
                  </div>

                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      icon="copy"
                      data-testid={`copy-link-${s.id}`}
                      onClick={async () => {
                        await copyAsync(s.link);
                        toast.success('Link disalin');
                      }}
                    />
                    <Button
                      size="sm"
                      icon="eye"
                      onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                      data-testid={`detail-${s.id}`}
                    >
                      {expanded === s.id ? 'Tutup' : 'Caption'}
                    </Button>
                    <Button size="sm" icon="trash" onClick={() => setConfirmDelete(s)} data-testid={`delete-${s.id}`} />
                  </div>
                </div>

                {expanded === s.id && (
                  <div className="px-4 pb-3" data-testid={`detail-panel-${s.id}`}>
                    <pre className="text-[11px] whitespace-pre-wrap break-words p-2.5 rounded-lg surface-2 border hairline font-sans leading-relaxed">
                      {s.caption || '(caption tidak tersimpan)'}
                    </pre>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Hapus catatan ini?"
        message={`Catatan "${confirmDelete?.title || confirmDelete?.link || ''}" akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={confirmClear}
        title="Bersihkan seluruh riwayat?"
        message="Semua catatan berbagi akan dihapus permanen. Template dan pengaturan tidak terpengaruh."
        confirmLabel="Ya, Bersihkan"
        onConfirm={clearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}

function topPlatform(perPlatform) {
  const entries = Object.entries(perPlatform || {});
  if (entries.length === 0) return '—';
  const [name, n] = entries.sort((a, b) => b[1] - a[1])[0];
  return `${name} (${n})`;
}

function StatCard({ label, value, icon }) {
  return (
    <div className="card p-4" data-testid={`stat-${icon}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-dim">{label}</p>
        <span className="text-dim shrink-0">
          <Icon name={icon} size={16} />
        </span>
      </div>
      <p className="text-xl font-bold mt-1.5 capitalize">{value}</p>
    </div>
  );
}
