'use client';
import { useEffect } from 'react';

/** Pointer-following light for the sign-in hero and the card's edge light. Only transform/opacity move; the
 *  easing is time-based so it feels the same at any refresh rate. Disabled for touch and reduced motion. */
export default function AuthFx() {
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>('.auth-hero');
    const card = document.querySelector<HTMLElement>('.auth-card');
    const fine = matchMedia('(hover:hover) and (pointer:fine)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    if (!hero || !fine.matches) return;
    const [cyan, blue, light] = Array.from(hero.querySelectorAll<HTMLElement>('i'));
    let W = 0, H = 0;
    const ro = new ResizeObserver(() => { W = hero.offsetWidth; H = hero.offsetHeight; });
    ro.observe(hero);
    const goal = { x: .5, y: .5, g: 0 }, now = { x: .5, y: .5, g: 0 };
    let raf = 0, last = 0;
    const paint = () => {
      const px = (now.x - .5) * 2 * now.g, py = (now.y - .5) * 2 * now.g;
      cyan.style.transform = `translate3d(${-px * .14 * W}px,${py * .18 * H}px,0)`;
      blue.style.transform = `translate3d(${px * .16 * W}px,${py * .14 * H}px,0)`;
      light.style.transform = `translate3d(${now.x * W}px,${now.y * H}px,0)`;
      light.style.opacity = String(now.g);
    };
    const tick = (t: number) => {
      const dt = last ? Math.min(.05, (t - last) / 1000) : 1 / 60, k = 1 - Math.exp(-dt * 6); last = t;
      let moving = false;
      for (const n of ['x', 'y', 'g'] as const) { const d = goal[n] - now[n]; if (Math.abs(d) > .0005) { now[n] += d * k; moving = true; } else now[n] = goal[n]; }
      paint(); raf = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
    const fade = () => { if (goal.g) { goal.g = 0; wake(); } };
    const move = (e: PointerEvent) => {
      if (still.matches) return;
      if (e.pageY > H) { fade(); return; }
      goal.x = e.clientX / W; goal.y = e.pageY / H;
      if (now.g === 0) { now.x = goal.x; now.y = goal.y; }
      goal.g = 1; wake();
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', fade);
    // card edge light: at most one update per frame
    let cx = 0, cy = 0, queued = false;
    const edge = (e: PointerEvent) => {
      cx = e.clientX; cy = e.clientY;
      if (queued || !card) return; queued = true;
      requestAnimationFrame(() => { const b = card.getBoundingClientRect(); card.style.setProperty('--cx', cx - b.left + 'px'); card.style.setProperty('--cy', cy - b.top + 'px'); queued = false; });
    };
    card?.addEventListener('pointermove', edge, { passive: true });
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      document.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', fade);
      card?.removeEventListener('pointermove', edge);
    };
  }, []);
  return null;
}
