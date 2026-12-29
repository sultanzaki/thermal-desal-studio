'use client';
import { useState } from 'react';
import { api } from '@/lib/client.ts';

export default function LoginForm() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      await api('POST', '/api/auth/login', { email: f.get('email'), password: f.get('password') });
      window.location.assign('/');
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required autoFocus maxLength={254} /></div>
      <div className="field"><label htmlFor="password">Password</label>
        <div className="pw"><input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required maxLength={256} /><button type="button" aria-pressed={show} onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button></div>
      </div>
      <button className={`btn primary ${busy ? 'is-busy' : ''}`} disabled={busy}>Sign in</button>
      <p className="auth-foot">Forgot your password? Ask your administrator.</p>
    </form>
  );
}
