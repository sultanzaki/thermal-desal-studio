'use client';
import { useState } from 'react';
import { api } from '@/lib/client.ts';

export default function SetupForm() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      await api('POST', '/api/auth/setup', { token: f.get('token'), email: f.get('email'), name: f.get('name'), password: f.get('password') });
      window.location.assign('/login');
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="field"><label htmlFor="token">Setup code</label><input id="token" name="token" type="password" autoComplete="off" required maxLength={256} /></div>
      <div className="field"><label htmlFor="name">Your name</label><input id="name" name="name" maxLength={80} autoComplete="name" /></div>
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" required maxLength={254} autoComplete="username" /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" required minLength={12} maxLength={256} autoComplete="new-password" /><span className="hint">At least 12 characters.</span></div>
      <button className={`btn primary ${busy ? 'is-busy' : ''}`} disabled={busy}>Create administrator</button>
    </form>
  );
}
