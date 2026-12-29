'use client';
import { useState } from 'react';
import { api, toast } from '@/lib/client.ts';

export default function ProfileForm({ name, email }: { name: string; email: string }) {
  return (
    <div className="settings">
      <NameForm name={name} email={email} />
      <PasswordForm />
    </div>
  );
}

function NameForm({ name, email }: { name: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('POST', '/api/profile', { name: new FormData(e.currentTarget).get('name') }); toast('Name saved'); window.location.reload(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <form className="panel panel-pad" onSubmit={submit}>
      <h2>Your details</h2><p>Only an administrator can change your email.</p>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="field"><label htmlFor="name">Display name</label><input id="name" name="name" defaultValue={name} maxLength={80} autoComplete="name" /></div>
      <div className="field"><label htmlFor="email">Email</label><input id="email" value={email} readOnly /></div>
      <div className="form-actions"><button className={`btn primary ${busy ? 'is-busy' : ''}`} disabled={busy}>Save name</button></div>
    </form>
  );
}

function PasswordForm() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [next, setNext] = useState('');
  const [show, setShow] = useState(false);
  const long = next.length >= 12;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    setBusy(true); setMsg(null);
    try {
      await api('POST', '/api/profile', { name: undefined, currentPassword: f.get('currentPassword'), newPassword: f.get('newPassword') });
      toast('Password changed'); setMsg({ ok: true, text: 'Password changed. Your other devices were signed out.' }); form.reset(); setNext('');
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }); } finally { setBusy(false); }
  }
  return (
    <form className="panel panel-pad" onSubmit={submit}>
      <h2>Password</h2><p>Choose something you do not use anywhere else.</p>
      {msg && <div className={`alert ${msg.ok ? 'ok' : 'err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
      <div className="field"><label htmlFor="cur">Current password</label><input id="cur" name="currentPassword" type="password" autoComplete="current-password" required maxLength={256} /></div>
      <div className="field"><label htmlFor="new">New password</label>
        <div className="pw"><input id="new" name="newPassword" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={256} value={next} onChange={e => setNext(e.target.value)} /><button type="button" aria-pressed={show} onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button></div>
      </div>
      <div className="rules" aria-live="polite"><span className={long ? 'met' : ''}>{long ? '✓' : '○'} 12 or more characters</span></div>
      <div className="form-actions"><button className={`btn primary ${busy ? 'is-busy' : ''}`} disabled={busy || !long}>Change password</button></div>
    </form>
  );
}
