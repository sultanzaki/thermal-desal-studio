'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
/** Small pieces shared by the process workspaces. */
export const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

export function Num({ label, unit, value, onChange, step = 'any', scale = 1, hint, optional }: { label: string; unit: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: string; scale?: number; hint?: string; optional?: boolean }) {
  const shown = value === undefined ? '' : Number((value * scale).toPrecision(8));
  return (
    <label className="st-field">{label}
      <span>
        <input type="number" inputMode="decimal" step={step} value={shown} placeholder={optional ? 'auto' : undefined}
          onChange={e => onChange(e.target.value === '' ? (optional ? undefined : NaN) : Number(e.target.value) / scale)} />
        {unit && <i>{unit}</i>}
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Kpi({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return <div className="st-kpi"><span>{label}</span><b>{value}{unit && <small> {unit}</small>}</b>{sub && <em>{sub}</em>}</div>;
}

export interface Series { name: string; cls: string; values: number[]; unit?: string; digits?: number }

/** Line chart over a category axis (stage or effect number), with a hover read-out for every series. */
export function LineChart({ labels, series, xLabel, unit = '°C', every = 1 }: { labels: (string | number)[]; series: Series[]; xLabel: string; unit?: string; every?: number }) {
  const W = 760, H = 270, L = 48, R = 16, T = 14, B = 38, n = labels.length;
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap(s => s.values);
  const lo = Math.floor(Math.min(...all) / 5) * 5 - 5, hi = Math.ceil(Math.max(...all) / 5) * 5;
  const x = (i: number) => L + ((i + 0.5) / n) * (W - L - R);
  const y = (t: number) => T + (1 - (t - lo) / (hi - lo)) * (H - T - B);
  const step = Math.max(5, Math.ceil((hi - lo) / 6 / 5) * 5);
  const ticks: number[] = []; for (let t = lo; t <= hi; t += step) ticks.push(t);
  const move = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * n - 0.5))));
  };
  const line = (v: number[]) => v.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(t).toFixed(1)}`).join(' ');
  return (
    <figure className="st-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.map(s => s.name).join(', ')} by ${xLabel.toLowerCase()}`} onMouseMove={move} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {labels.map((l, i) => (i % every === 0 || i === n - 1) && <text key={i} x={x(i)} y={H - 18} textAnchor="middle">{l}</text>)}
        <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" className="axis">{xLabel}</text>
        <text x={12} y={(T + H - B) / 2} transform={`rotate(-90 12 ${(T + H - B) / 2})`} textAnchor="middle" className="axis">{unit}</text>
        {series.map(s => <path key={s.name} className={s.cls} pathLength={1} d={line(s.values)} />)}
        {n <= 14 && series.map(s => s.values.map((v, i) => <circle key={s.name + i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.2} className={s.cls} />))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cross" />}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} className="hit" />
      </svg>
      {hover !== null && (
        <div className="st-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(T / H) * 100}%` }} role="status">
          <b>{xLabel} {labels[hover]}</b>
          {series.map(s => <div key={s.name}><i className={`sw ${s.cls}`} style={{ width: 8, height: 8, borderRadius: '50%' }} />{s.name}<span>{fmt(s.values[hover], s.digits ?? 1)} {s.unit ?? unit}</span></div>)}
        </div>
      )}
      <figcaption>{series.map(s => <span key={s.name}><i className={`sw ${s.cls}`} />{s.name} </span>)}</figcaption>
    </figure>
  );
}

const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
export const CheckIcon = () => svg(<><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.7 2.7L16 9.5" /></>);
export const AlertIcon = () => svg(<><path d="M12 3.5 2.8 19.5h18.4z" /><path d="M12 10v4.2M12 17v.1" /></>);
/** One glyph per process, drawn like the process itself. */
export const PROCESS_ICON: Record<string, ReactNode> = {
  med: svg(<><rect x="3" y="6" width="4.5" height="11" rx="1" /><rect x="9.8" y="6" width="4.5" height="11" rx="1" /><rect x="16.5" y="6" width="4.5" height="11" rx="1" /><path d="M7.5 9h2.3M14.3 9h2.2" /></>),
  msf: svg(<><rect x="2.5" y="7" width="19" height="10" rx="2" /><path d="M7 7v10M11.7 7v10M16.4 7v10M4.5 14h2M9.2 14h2M13.9 14h2.2M18.6 14h1" /></>),
  mvc: svg(<><rect x="3" y="4.5" width="9" height="11" rx="1.5" /><circle cx="17" cy="15.5" r="4" /><path d="M12 8h5v7.5M3 19.5h10" /></>),
  tvc: svg(<><path d="M3 9.5h6l3 2.5-3 2.5H3z" /><path d="M12 12h9M15 7v3M15 14v3" /><path d="M9 12H3" /></>),
  compare: svg(<><path d="M5 20V10M12 20V4M19 20v-7" /></>),
};

/** One-line verdict above the results: warnings, or "all balances close". */
export function Banner({ warnings, balancePct }: { warnings: number; balancePct: number }) {
  const closed = balancePct < 1e-4;
  const ok = warnings === 0 && closed;
  return (
    <div className={`st-banner ${ok ? '' : 'warn'}`} role="status">
      {ok ? <CheckIcon /> : <AlertIcon />}
      <div>{ok ? 'Design is consistent' : warnings > 0 ? `${warnings} point${warnings > 1 ? 's' : ''} to review` : 'Balance does not close'}
        {' '}<span>{ok ? 'Mass, salt and energy balances close and no limits are exceeded.' : warnings > 0 ? 'See the notes below. The design still calculates.' : 'Energy balance error is above 0.0001 %; treat the results with care.'}</span></div>
    </div>
  );
}

/** Plant balance as three checks rather than a table of exponents. */
export function BalanceChips({ mass, salt, energy, energyPct, basis }: { mass: number; salt: number; energy: number; energyPct: number; basis: string }) {
  const chip = (label: string, value: string, ok: boolean) => <div className={`st-check-chip ${ok ? '' : 'bad'}`}><CheckIcon /><div><b>{label}</b><small>{value}</small></div></div>;
  return (
    <>
      <p className="st-note">Whole plant, everything that enters and leaves. A correct model closes to rounding error. Basis: {basis}.</p>
      <div className="st-checks">
        {chip('Mass', `${mass.toExponential(1)} kg/s`, Math.abs(mass) < 1e-6)}
        {chip('Salt', `${salt.toExponential(1)} kg/s`, Math.abs(salt) < 1e-6)}
        {chip('Energy', `${energy.toExponential(1)} kW (${energyPct.toExponential(1)} %)`, energyPct < 1e-4)}
      </div>
    </>
  );
}

/** Restores defaults but keeps the previous values for a few seconds, so a misclick costs nothing. */
export function ResetButton<T>({ current, defaults, onChange }: { current: T; defaults: T; onChange: (v: T) => void }) {
  const [undo, setUndo] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const reset = () => {
    setUndo(current); onChange({ ...defaults });
    clearTimeout(timer.current); timer.current = setTimeout(() => setUndo(null), 8000);
  };
  const restore = () => { if (undo) onChange(undo); setUndo(null); clearTimeout(timer.current); };
  return (
    <div className="st-reset">
      <button type="button" className="st-btn" onClick={reset}>Reset to defaults</button>
      {undo && <div className="st-undo" role="status"><span>Defaults restored</span><button type="button" onClick={restore}>Undo</button></div>}
    </div>
  );
}

const PAINT = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'letter-spacing'];

/** Saves the flow diagram next to it as a PNG, with the page styles baked in so it looks the same. */
export function DiagramExport({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  async function run(e: React.MouseEvent<HTMLButtonElement>) {
    const svg = e.currentTarget.closest('.st-card')?.querySelector('svg.st-svg, .st-diagram svg') as SVGSVGElement | null;
    if (!svg) return;
    setBusy(true);
    try {
      const vb = svg.viewBox.baseVal, w = vb.width || svg.clientWidth, h = vb.height || svg.clientHeight;
      const clone = svg.cloneNode(true) as SVGSVGElement;
      const src = [svg, ...svg.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')];
      src.forEach((el, i) => {
        const cs = getComputedStyle(el), d = dst[i] as SVGElement;
        for (const k of PAINT) d.style.setProperty(k, cs.getPropertyValue(k));
        d.style.animation = 'none';
      });
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', String(w)); clone.setAttribute('height', String(h));
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
      const img = new Image(); img.src = url; await img.decode();
      const k = 2, pad = 16, c = document.createElement('canvas');
      c.width = (w + pad * 2) * k; c.height = (h + pad * 2) * k;
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.drawImage(img, pad, pad, w, h);
      URL.revokeObjectURL(url);
      const a = document.createElement('a'); a.download = `${name.replace(/[^\w-]+/g, '_')}_flow_diagram.png`; a.href = c.toDataURL('image/png'); a.click();
    } finally { setBusy(false); }
  }
  return <button type="button" className="st-btn st-card-act" onClick={run} disabled={busy} title="Download the diagram as an image">{busy ? 'Preparing…' : 'Save as PNG'}</button>;
}
