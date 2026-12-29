const TONES = ['#087de0', '#0e93ae', '#5a6fd6', '#b9822f', '#1a8a5c', '#7a5ac8'];
const tone = (s: string) => TONES[[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];

/** Initials on a colour derived from the email, so the same person always looks the same. */
export default function Avatar({ name, email, size = '' }: { name?: string; email: string; size?: '' | 'lg' | 'sm' }) {
  const source = (name || email).trim();
  const initials = source.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
  return <span className={`avatar ${size}`} style={{ background: tone(email) }} aria-hidden="true">{initials}</span>;
}
