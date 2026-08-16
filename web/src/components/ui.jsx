import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { REMOTE } from '../lib/store.js';

/* --------------------------------- Button -------------------------------- */

const VARIANTS = {
  primary: 'bg-brand-600 hover:bg-brand-700 text-white border-transparent',
  danger: 'bg-red-600 hover:bg-red-700 text-white border-transparent',
  success: 'bg-emerald-600 hover:bg-emerald-700 text-white border-transparent',
  ghost: 'bg-transparent hover:bg-black/5 dark:hover:bg-white/5 text-inherit',
  outline: 'bg-transparent hover:bg-black/5 dark:hover:bg-white/5 text-inherit',
};

/*
 * Tinggi minimum mengikuti anjuran sasaran sentuh di layar HP.
 * Tanpa ini tombol "sm" hanya setinggi 30px — terlalu kecil untuk jari.
 */
const SIZES = {
  sm: 'text-xs px-3 py-2 gap-1.5 rounded-lg min-h-[38px] min-w-[38px]',
  md: 'text-sm px-3.5 py-2.5 gap-2 rounded-lg min-h-[44px] min-w-[44px]',
  lg: 'text-base px-5 py-3.5 gap-2.5 rounded-xl font-semibold min-h-[54px]',
};

export function Button({
  children,
  variant = 'outline',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  className = '',
  ...rest
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center border hairline font-medium transition-colors select-none
        disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500
        ${VARIANTS[variant] || VARIANTS.outline} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="spin inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full" />
      ) : icon ? (
        <Icon name={icon} size={size === 'lg' ? 20 : 16} />
      ) : null}
      {children}
    </button>
  );
}

/* ---------------------------------- Card ---------------------------------- */

export function Card({ title, subtitle, actions, children, className = '', bodyClass = 'p-4', ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {(title || actions) && (
        <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3 px-4 py-3 border-b hairline">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="text-xs text-dim mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/* --------------------------------- Fields --------------------------------- */

export function Field({ label, help, error, required, children, htmlFor }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-medium">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? <p className="text-xs text-red-500">{error}</p> : help ? <p className="text-xs text-dim leading-relaxed">{help}</p> : null}
    </div>
  );
}

export function Input(props) {
  return <input className="input-base" {...props} />;
}

export function Textarea({ rows = 4, ...props }) {
  return <textarea rows={rows} className="input-base resize-y font-mono text-[13px] leading-relaxed" {...props} />;
}

export function Select({ options = [], ...props }) {
  return (
    <select className="input-base" {...props}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SecretInput({ value, onChange, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input-base pr-10" type={show ? 'text' : 'password'} value={value} onChange={onChange} {...props} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        title={show ? 'Sembunyikan' : 'Tampilkan'}
        aria-label={show ? 'Sembunyikan' : 'Tampilkan'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-dim hover:text-inherit"
      >
        <Icon name="eye" size={16} />
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled, id, ...rest }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      /* Area sentuh 36px, tapi pilnya tetap terlihat ramping 28px. */
      className="relative inline-flex shrink-0 items-center justify-center min-h-[36px] min-w-[3.5rem] disabled:opacity-40"
      {...rest}
    >
      <span
        className={`relative block h-7 w-[3.25rem] rounded-full transition-colors ${
          checked ? 'bg-brand-600' : 'bg-ink-300 dark:bg-ink-700'
        }`}
      >
        <span
          className={`absolute left-0 top-1/2 -translate-y-1/2 block h-[22px] w-[22px] rounded-full bg-white transition-transform ${
            checked ? 'translate-x-[1.75rem]' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

/* --------------------------------- Badge ---------------------------------- */

const BADGE_TONES = {
  neutral: 'bg-ink-100 text-ink-700 dark:bg-ink-800 dark:text-ink-300',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  danger: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300',
  warn: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  info: 'bg-brand-500/15 text-brand-600 dark:text-brand-400',
};

export function Badge({ tone = 'neutral', children, className = '', ...rest }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${BADGE_TONES[tone] || BADGE_TONES.neutral} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}

/**
 * Menerangkan apakah data yang dilihat ini dipakai bersama atau berhenti di
 * perangkat ini saja. Penting ditampilkan: tanpa penanda ini pengguna tidak
 * punya cara tahu apakah yang mereka tambahkan akan terlihat rekannya.
 */
export function SharedBadge({ className = '' }) {
  return REMOTE.enabled ? (
    <Badge tone="success" className={className} title="Tersimpan di server — terlihat oleh semua orang, di perangkat mana pun">
      <Icon name="check" size={11} /> Dipakai bersama
    </Badge>
  ) : (
    <Badge
      tone="warn"
      className={className}
      title="Supabase belum disetel — data hanya tersimpan di browser ini"
      data-testid="badge-local-only"
    >
      <Icon name="warn" size={11} /> Hanya di perangkat ini
    </Badge>
  );
}

export const STATUS_TONE = {
  success: 'success',
  connected: 'success',
  running: 'success',
  live: 'success',
  failed: 'danger',
  error: 'danger',
  pending: 'neutral',
  disconnected: 'neutral',
  stopped: 'neutral',
  skipped: 'warn',
  reconnecting: 'warn',
  preparing: 'info',
  ended: 'neutral',
};

export const STATUS_LABEL = {
  success: 'Berhasil',
  connected: 'Terhubung',
  running: 'Berjalan',
  live: 'Sedang Live',
  failed: 'Gagal',
  error: 'Error',
  pending: 'Menunggu',
  disconnected: 'Belum Terhubung',
  stopped: 'Berhenti',
  skipped: 'Dilewati',
  reconnecting: 'Menyambung Ulang',
  preparing: 'Menyiapkan',
  ended: 'Selesai',
  stopping: 'Menghentikan',
};

export function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status] || 'neutral'}>{STATUS_LABEL[status] || status}</Badge>;
}

/* --------------------------------- Modal ---------------------------------- */

export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={`relative w-full ${width} card shadow-2xl animate-slide-in`}>
        <header className="flex items-center justify-between px-4 py-3 border-b hairline">
          <h3 className="text-sm font-semibold">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1 rounded text-dim hover:text-inherit">
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="p-4 max-h-[65vh] overflow-y-auto">{children}</div>
        {footer && <footer className="flex justify-end gap-2 px-4 py-3 border-t hairline">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Ya, Lanjutkan', onConfirm, onCancel, danger = true }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      width="max-w-md"
      footer={
        <>
          <Button onClick={onCancel} data-testid="confirm-cancel">
            Batal
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} data-testid="confirm-ok">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-dim leading-relaxed">{message}</p>
    </Modal>
  );
}

/* --------------------------------- Toast ---------------------------------- */

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (tone, message, ttl = 4500) => {
      const id = ++idRef.current;
      setToasts((t) => [...t, { id, tone, message }]);
      if (ttl) setTimeout(() => dismiss(id), ttl);
      return id;
    },
    [dismiss]
  );

  const value = useMemo(
    () => ({
      success: (m, ttl) => push('success', m, ttl),
      error: (m, ttl) => push('danger', m, ttl ?? 7000),
      info: (m, ttl) => push('info', m, ttl),
      warn: (m, ttl) => push('warn', m, ttl),
      dismiss,
    }),
    [push, dismiss]
  );

  const ICONS = { success: 'check', danger: 'x', warn: 'warn', info: 'info' };

  return (
    <ToastCtx.Provider value={value}>
      {children}
      {/*
        Toast sengaja diletakkan di bawah-tengah dan dinaikkan 5rem:
        pojok kanan-atas dipakai tombol aksi tiap kartu, dan bilah
        "Simpan" di halaman Pengaturan menempel di dasar layar —
        keduanya tidak boleh tertutup notifikasi.
        Container tidak menangkap klik; hanya kartu toast yang menangkap.
      */}
      <div
        className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[60] flex flex-col-reverse gap-2 w-[min(92vw,26rem)] pointer-events-none"
        data-testid="toast-region"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            data-testid="toast"
            data-toast-id={t.id}
            data-tone={t.tone}
            /* Kartu toast sengaja tidak menangkap klik: notifikasi tidak boleh
               menghalangi tombol di bawahnya. Hanya tombol tutup yang aktif. */
            className="card shadow-lg px-3.5 py-3 flex items-start gap-2.5 animate-slide-in pointer-events-none"
          >
            <span
              className={`mt-0.5 shrink-0 ${
                t.tone === 'success' ? 'text-emerald-500' : t.tone === 'danger' ? 'text-red-500' : t.tone === 'warn' ? 'text-amber-500' : 'text-brand-500'
              }`}
            >
              <Icon name={ICONS[t.tone] || 'info'} size={16} />
            </span>
            <p className="text-[13px] leading-relaxed flex-1 whitespace-pre-wrap break-words">{t.message}</p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="text-dim hover:text-inherit shrink-0 pointer-events-auto"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast harus dipakai di dalam ToastProvider');
  return ctx;
}

/* -------------------------------- Lain-lain -------------------------------- */

export function EmptyState({ icon = 'info', title, message, action }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="inline-flex items-center justify-center w-11 h-11 rounded-full surface-3 text-dim mb-3">
        <Icon name={icon} size={20} />
      </div>
      <p className="text-sm font-medium">{title}</p>
      {message && <p className="text-xs text-dim mt-1 max-w-sm mx-auto leading-relaxed">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 16 }) {
  return (
    <span
      className="spin inline-block border-2 border-current border-t-transparent rounded-full align-middle"
      style={{ width: size, height: size }}
    />
  );
}

export function CopyButton({ value, label = 'Salin', size = 'sm' }) {
  const toast = useToast();
  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(value ?? ''));
      } else {
        const ta = document.createElement('textarea');
        ta.value = String(value ?? '');
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      toast.success('Disalin ke clipboard');
    } catch {
      toast.error('Browser menolak akses clipboard. Salin manual dari kolom teks.');
    }
  };
  return (
    <Button size={size} icon="copy" onClick={copy} data-testid="copy-button">
      {label}
    </Button>
  );
}

export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`inline-flex p-1 rounded-xl surface-3 gap-1 ${className}`} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          data-testid={`tab-${t.value}`}
          onClick={() => onChange(t.value)}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            value === t.value ? 'bg-[var(--surface)] shadow-sm' : 'text-dim hover:text-inherit'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(fromISO, toISO) {
  if (!fromISO) return '—';
  const start = new Date(fromISO).getTime();
  const end = toISO ? new Date(toISO).getTime() : Date.now();
  let s = Math.max(0, Math.floor((end - start) / 1000));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}
