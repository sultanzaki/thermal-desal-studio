'use client';
import { useEffect, useState } from 'react';

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function relative(iso: string) {
  const s = (new Date(iso).getTime() - Date.now()) / 1000, a = Math.abs(s);
  if (a < 45) return 'just now';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  return absolute(iso);
}
/** Fixed format and time zone, so the server and the browser always render the same first paint. */
const absolute = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * "5 minutes ago". The first render is a deterministic date (same on server and client, so hydration never
 * mismatches); the relative text takes over right after mount and refreshes every minute.
 */
export default function TimeAgo({ iso }: { iso: string }) {
  const [text, setText] = useState(() => absolute(iso));
  useEffect(() => {
    const tick = () => setText(relative(iso));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [iso]);
  return <time dateTime={iso} title={new Date(iso).toLocaleString('en-GB')}>{text}</time>;
}
