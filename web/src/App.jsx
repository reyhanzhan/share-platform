import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Icon from './components/Icon.jsx';
import { Button } from './components/ui.jsx';
import { REMOTE, api } from './lib/api.js';

import Share from './pages/Share.jsx';
import FindGroups from './pages/FindGroups.jsx';
import Groups from './pages/Groups.jsx';
import Templates from './pages/Templates.jsx';
import History from './pages/History.jsx';
import Settings from './pages/Settings.jsx';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const NAV = [
  { to: '/', label: 'Bagikan', icon: 'send', end: true },
  { to: '/cari-grup', label: 'Cari Grup', icon: 'search' },
  { to: '/grup', label: 'Grup Facebook', icon: 'plug' },
  { to: '/template', label: 'Template Pesan', icon: 'message' },
  { to: '/riwayat', label: 'Riwayat', icon: 'history' },
  { to: '/pengaturan', label: 'Pengaturan', icon: 'settings' },
];

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('sharehub-theme') || 'dark');
  const [overview, setOverview] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bootError, setBootError] = useState('');
  const location = useLocation();
  const mounted = useRef(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('sharehub-theme', theme);
  }, [theme]);

  const refresh = useCallback(async () => {
    try {
      const data = await api.overview();
      if (!mounted.current) return null;
      setOverview(data);
      setBootError('');
      return data;
    } catch (err) {
      if (mounted.current) setBootError(err.message);
      return null;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  useEffect(() => setSidebarOpen(false), [location.pathname]);

  const ctx = { overview, refresh, theme, setTheme };
  const activeNav = NAV.find((n) => (n.end ? n.to === location.pathname : location.pathname.startsWith(n.to)));

  return (
    <AppCtx.Provider value={ctx}>
      <div className="min-h-full flex">
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-60 shrink-0 border-r hairline flex flex-col transition-transform
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
          style={{ background: 'var(--surface)' }}
        >
          <div className="flex items-center gap-2.5 px-4 h-16 border-b hairline">
            <div className="w-9 h-9 rounded-xl bg-brand-600 text-white grid place-items-center shrink-0">
              <Icon name="send" size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">{overview?.settings?.brand_name || 'Share Hub'}</p>
              <p className="text-[11px] text-dim leading-tight">Sebar link live sekali klik</p>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navigasi utama">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-testid={`nav-${item.to === '/' ? 'bagikan' : item.to.slice(1)}`}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                    isActive ? 'bg-brand-600 text-white font-medium' : 'text-dim hover:bg-black/5 dark:hover:bg-white/5 hover:text-inherit'
                  }`
                }
              >
                <Icon name={item.icon} size={17} />
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="p-3 border-t hairline">
            <Button
              size="sm"
              icon={theme === 'dark' ? 'sun' : 'moon'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="w-full"
              data-testid="theme-toggle"
            >
              Mode {theme === 'dark' ? 'Terang' : 'Gelap'}
            </Button>
          </div>
        </aside>

        {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        <div className="flex-1 min-w-0 flex flex-col">
          <header
            className="h-16 shrink-0 border-b hairline flex items-center gap-3 px-4 sticky top-0 z-20"
            style={{ background: 'var(--surface)' }}
          >
            <button
              type="button"
              className="lg:hidden p-2 -ml-2 rounded-lg text-dim"
              onClick={() => setSidebarOpen((s) => !s)}
              aria-label="Buka menu"
              data-testid="sidebar-toggle"
            >
              <Icon name="menu" size={20} />
            </button>
            <h1 className="text-sm font-semibold truncate">{activeNav?.label || 'Share Hub'}</h1>
            <span className="ml-auto text-[11px] text-dim hidden sm:inline">
              {REMOTE.provider === 'neon'
                ? 'Data bersama · Neon'
                : REMOTE.provider === 'supabase'
                  ? 'Data bersama · Supabase'
                  : 'Data lokal · perangkat ini'}
            </span>
          </header>

          <main className="flex-1 p-4 lg:p-6 max-w-[1200px] w-full mx-auto">
            {bootError && (
              <div className="card border-red-500/40 bg-red-500/5 p-3.5 mb-4 flex items-start gap-2.5" data-testid="boot-error">
                <span className="text-red-500 mt-0.5">
                  <Icon name="warn" size={16} />
                </span>
                <div className="text-[13px]">
                  <p className="font-medium">Data belum dapat dimuat</p>
                  <p className="text-dim mt-0.5">{bootError}</p>
                </div>
                <Button size="sm" icon="refresh" onClick={refresh} className="ml-auto shrink-0">
                  Coba Lagi
                </Button>
              </div>
            )}

            {/*
              Tanpa pemberitahuan ini, orang mengira data sudah dipakai bersama
              padahal masih berhenti di browsernya sendiri — dan baru sadar
              setelah rekannya membuka website dan mendapati daftarnya kosong.
            */}
            {!REMOTE.enabled && (
              <div className="card border-amber-500/40 bg-amber-500/5 p-3.5 mb-4 flex items-start gap-2.5" data-testid="local-only-notice">
                <span className="text-amber-500 mt-0.5">
                  <Icon name="warn" size={16} />
                </span>
                <div className="text-[13px]">
                  <p className="font-medium">Data masih tersimpan di perangkat ini saja</p>
                  <p className="text-dim mt-0.5 leading-relaxed">
                    {REMOTE.problem ||
                      'Grup dan judul yang Anda tambahkan belum bisa dilihat orang lain. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY (lihat web/.env.example), lalu jalankan supabase/schema.sql di Supabase.'}
                  </p>
                </div>
              </div>
            )}

            <Routes>
              <Route path="/" element={<Share />} />
              <Route path="/cari-grup" element={<FindGroups />} />
              <Route path="/grup" element={<Groups />} />
              <Route path="/template" element={<Templates />} />
              <Route path="/riwayat" element={<History />} />
              <Route path="/pengaturan" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </AppCtx.Provider>
  );
}
