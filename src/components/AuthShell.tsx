import type { ReactNode } from 'react';
import AuthFx from './AuthFx.tsx';

/** Sign-in and setup: a navy gradient hero with the company mark, and a single card that overlaps its fade. */
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <header className="auth-top">
        <img src="/assets/zekindo-chemicals-white.png" alt="ZEKINDO Chemicals" width="132" height="44" />
        <a href="https://zekindo.co.id/">Corporate website</a>
      </header>
      <div className="auth-hero" aria-hidden="true"><b><i className="cyan" /><i className="blue" /><i className="light" /></b></div>
      <AuthFx />
      <main className="auth-main">
        <div className="auth-card">
          {children}
        </div>
        <p className="auth-copy">© 2026 PT Zeus Kimiatama Indonesia</p>
      </main>
    </div>
  );
}
