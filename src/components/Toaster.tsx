'use client';
import { useEffect, useState } from 'react';

interface Item { id: number; text: string; kind: 'ok' | 'error'; out?: boolean }

/** Small non-blocking confirmations ("Project renamed") so actions never feel silent. */
export default function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { text, kind } = (e as CustomEvent).detail as { text: string; kind: 'ok' | 'error' };
      const id = ++n;
      setItems(list => [...list.slice(-2), { id, text, kind }]);
      setTimeout(() => setItems(list => list.map(i => (i.id === id ? { ...i, out: true } : i))), kind === 'error' ? 5200 : 2800);
      setTimeout(() => setItems(list => list.filter(i => i.id !== id)), kind === 'error' ? 5420 : 3020);
    };
    window.addEventListener('ui:toast', on);
    return () => window.removeEventListener('ui:toast', on);
  }, []);
  return <div className="toasts" role="status" aria-live="polite">{items.map(i => <div key={i.id} className={`toast ${i.kind} ${i.out ? 'out' : ''}`}>{i.text}</div>)}</div>;
}
