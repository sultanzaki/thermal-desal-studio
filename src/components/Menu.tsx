'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconMore } from './icons.tsx';

/** "⋯" button with a popover list. Closes on outside click, Escape and after choosing an item. */
export default function Menu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); wrap.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={wrap}>
      <button type="button" className="icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><IconMore /></button>
      {open && <div className="menu" role="menu" onClick={e => { if ((e.target as Element).closest('button')) setOpen(false); }}>{children}</div>}
    </div>
  );
}
