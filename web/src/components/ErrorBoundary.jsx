import { Component } from 'react';

/**
 * Menahan error render agar satu komponen bermasalah tidak
 * membuat seluruh aplikasi jadi layar kosong.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Share Hub — error pada antarmuka:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-screen grid place-items-center p-6" data-testid="error-boundary">
        <div className="card p-6 max-w-lg w-full text-center">
          <div className="w-11 h-11 rounded-full bg-red-500/15 text-red-500 grid place-items-center mx-auto mb-3">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 2 1 21h22L12 2Zm1 14h-2v2h2v-2Zm0-7h-2v5h2V9Z" />
            </svg>
          </div>
          <h1 className="text-base font-semibold">Terjadi kesalahan pada tampilan</h1>
          <p className="text-xs text-dim mt-1.5 leading-relaxed">
            Siaran yang sedang berjalan tidak terpengaruh — ini hanya masalah di halaman. Muat ulang untuk melanjutkan.
          </p>
          <pre className="text-[11px] text-left text-dim mt-3 p-2.5 rounded-lg surface-2 border hairline overflow-x-auto">
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <div className="flex gap-2 justify-center mt-4">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="px-3.5 py-2 text-sm rounded-lg border hairline"
              data-testid="error-retry"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3.5 py-2 text-sm rounded-lg bg-brand-600 text-white"
              data-testid="error-reload"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      </div>
    );
  }
}
