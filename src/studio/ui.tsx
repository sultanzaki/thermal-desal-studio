'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
/** Small pieces shared by the process workspaces. */
export const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

export function Num({ label, unit, value, onChange, step = 'any', scale = 1, hint, optional }: { label: string; unit: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: string; scale?: number; hint?: string; optional?: boolean }) {
  const shown = value === undefined ? '' : Number((value * scale).toPrecision(8));
  return (
    <label className="st-field">
      <span className="lbl">{label}{hint && <b className="st-i" title={hint} aria-label={hint}>i</b>}</span>
      <span className="ctl">
        <input type="number" inputMode="decimal" step={step} value={shown} placeholder={optional ? 'auto' : undefined}
          onChange={e => onChange(e.target.value === '' ? (optional ? undefined : NaN) : Number(e.target.value) / scale)} />
        <i>{unit || '–'}</i>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** A select laid out like the numeric fields. */
export function Sel({ label, value, onChange, options, hint }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; hint?: string }) {
  return (
    <label className="st-field">
      <span className="lbl">{label}{hint && <b className="st-i" title={hint} aria-label={hint}>i</b>}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** A collapsible group of inputs in the property panel. */
export function Group({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="st-group" open={open}><summary>{title}</summary><div className="st-rows">{children}</div></details>;
}

/** Result sections as tabs. All panes stay mounted (hidden when inactive) so a calculation made in one keeps its state. */
export function Panes({ id, panes, actions }: { id: string; panes: { id: string; label: string; node: ReactNode }[]; actions?: ReactNode }) {
  const key = `tds-pane:${id}`;
  const [active, setActive] = useState(panes[0].id);
  useEffect(() => { try { const v = localStorage.getItem(key); if (v && panes.some(p => p.id === v)) setActive(v); } catch { /* storage unavailable */ } }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (v: string, focus = false) => { setActive(v); try { localStorage.setItem(key, v); } catch { /* storage unavailable */ } if (focus) requestAnimationFrame(() => document.getElementById(`pane-tab-${v}`)?.focus()); };
  const onKey = (e: React.KeyboardEvent) => {
    const i = panes.findIndex(p => p.id === active);
    const to = e.key === 'ArrowRight' ? panes[(i + 1) % panes.length] : e.key === 'ArrowLeft' ? panes[(i - 1 + panes.length) % panes.length] : e.key === 'Home' ? panes[0] : e.key === 'End' ? panes[panes.length - 1] : null;
    if (to) { e.preventDefault(); pick(to.id, true); }
  };
  return (
    <>
      <div className="st-panebar">
        <div role="tablist" aria-label="Results" onKeyDown={onKey}>
          {panes.map(p => <button key={p.id} type="button" role="tab" id={`pane-tab-${p.id}`} aria-selected={p.id === active} aria-controls={`pane-${p.id}`} tabIndex={p.id === active ? 0 : -1} className={p.id === active ? 'on' : ''} onClick={() => pick(p.id)}>{p.label}</button>)}
        </div>
        {actions && <div className="st-panebar-act">{actions}</div>}
      </div>
      {panes.map(p => <div key={p.id} role="tabpanel" id={`pane-${p.id}`} aria-labelledby={`pane-tab-${p.id}`} className="st-pane" hidden={p.id !== active}>{p.node}</div>)}
    </>
  );
}

export interface StatusInfo { /** nothing entered yet */ idle?: boolean; error?: string; balance?: { mass: number; salt: number; energy: number; energyPct: number }; warnings?: number }

/** Bottom bar of the workspace: solver state, balance residuals, units. */
export function StatusBar({ status, canEdit = true }: { status: StatusInfo; canEdit?: boolean }) {
  const b = status.balance, warn = status.warnings ?? 0;
  const state = status.idle ? 'idle' : status.error ? 'bad' : warn > 0 || (b && b.energyPct >= 1e-4) ? 'warn' : 'ok';
  return (
    <footer className="st-status" role="status">
      <span className={`st-dot ${state}`} />
      <b>{status.idle ? 'Ready' : status.error ? 'Not solved' : 'Solved'}</b>
      {status.idle && <span className="st-seg">Enter the inputs, or load the example</span>}
      {status.error ? <span className="st-seg err" title={status.error}>{status.error}</span> : b && (
        <>
          <span className="st-seg" title="Mass balance residual of the whole plant">Mass <code>{b.mass.toExponential(1)}</code> kg/s</span>
          <span className="st-seg" title="Salt balance residual">Salt <code>{b.salt.toExponential(1)}</code> kg/s</span>
          <span className="st-seg" title="Energy balance residual">Energy <code>{b.energy.toExponential(1)}</code> kW</span>
          <span className="st-seg">{warn === 0 ? 'No warnings' : `${warn} warning${warn > 1 ? 's' : ''}`}</span>
        </>
      )}
      <span className="st-push" />
      {!canEdit && <span className="st-seg">View only</span>}
      <span className="st-seg">SI units · salinity in g/kg</span>
    </footer>
  );
}

/** The simulation workspace: property panel on the left, results in the middle, status bar below. */
export function Workspace({ canEdit, inputs, reset, status, children }: { canEdit: boolean; inputs: ReactNode; reset: ReactNode; status: StatusInfo; children: ReactNode }) {
  return (
    <div className="st-ws">
      <aside className="st-panel" aria-label="Inputs">
        <div className="st-panel-head"><span>Inputs</span></div>
        <fieldset className="st-inputs" disabled={!canEdit}>{inputs}{reset}</fieldset>
      </aside>
      <section className="st-center">{children}</section>
      <StatusBar status={status} canEdit={canEdit} />
    </div>
  );
}

export function Kpi({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return <div className="st-kpi"><span>{label}</span><b>{value}{unit && <small> {unit}</small>}</b>{sub && <em>{sub}</em>}</div>;
}

export interface Series { name: string; cls: string; values: number[]; unit?: string; digits?: number }

/** Line chart over a category axis (stage or effect number), with a hover read-out for every series. */
export function niceScale(min: number, max: number, count = 5) {
  if (!(max > min)) { max = min + 1; }
  const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Number(t.toPrecision(10)));
  return { lo, hi, ticks, step };
}

/** Line chart over a category axis (stage, effect, capacity...), with a hover read-out for every series.
 *  `mark` rings the current design point; `zero` starts the axis at zero (for quantities, not temperatures). */
const DASH = [undefined, '7 3', '2 3', '9 3 2 3'];
/** Point markers differ in shape so series stay apart in print and for colour-blind readers. */
function Mark({ k, cx, cy, r, cls }: { k: number; cx: number; cy: number; r: number; cls: string }) {
  const m = k % 4;
  if (m === 0) return <circle cx={cx} cy={cy} r={r} className={cls} />;
  if (m === 1) return <rect x={cx - r} y={cy - r} width={2 * r} height={2 * r} className={cls} />;
  if (m === 2) return <path d={`M${cx} ${cy - r * 1.2}L${cx + r * 1.15} ${cy + r * 0.9}H${cx - r * 1.15}Z`} className={`${cls} mk`} />;
  return <path d={`M${cx} ${cy - r * 1.3}L${cx + r * 1.3} ${cy}L${cx} ${cy + r * 1.3}L${cx - r * 1.3} ${cy}Z`} className={`${cls} mk`} />;
}

export function LineChart({ labels, series, xLabel, unit = '°C', every = 1, mark, zero = false, digits = 1, xs, compact = false, ref0 = false }: { labels: (string | number)[]; series: Series[]; xLabel: string; unit?: string; every?: number; mark?: number; zero?: boolean; digits?: number; xs?: number[]; compact?: boolean; ref0?: boolean }) {
  const W = compact ? 540 : 760, H = compact ? 280 : 270, L = 54, R = 16, T = 14, B = 38, n = labels.length;
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap(s => s.values);
  const { lo, hi, ticks, step } = niceScale(zero ? 0 : Math.min(...all), Math.max(...all));
  const dec = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  // With `xs` the points sit at their true numeric position (capacity is not evenly spaced), otherwise evenly.
  const x0 = xs ? Math.min(...xs) : 0, x1 = xs ? Math.max(...xs) : 1, pad = 14;
  const x = (i: number) => xs ? L + pad + ((xs[i] - x0) / (x1 - x0 || 1)) * (W - L - R - 2 * pad) : L + ((i + 0.5) / n) * (W - L - R);
  const y = (t: number) => T + (1 - (t - lo) / (hi - lo)) * (H - T - B);
  const move = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    if (xs) { let best = 0; for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; setHover(best); return; }
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * n - 0.5))));
  };
  const line = (v: number[]) => v.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(t).toFixed(1)}`).join(' ');
  const right = hover !== null && hover < n / 2;
  return (
    <figure className="st-chart">
      <div className="st-plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.map(s => s.name).join(', ')} by ${xLabel.toLowerCase()}`} onMouseMove={move} onMouseLeave={() => setHover(null)}>
          {ticks.map((t, k) => <g key={t}>
            {k > 0 && <line x1={L} x2={W - R} y1={y((t + ticks[k - 1]) / 2)} y2={y((t + ticks[k - 1]) / 2)} className="grid minor" />}
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><path d={`M${L - 5} ${y(t)}H${L}`} className="tick" />
            <text x={L - 9} y={y(t) + 4} textAnchor="end">{t.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}</text></g>)}
          <rect x={L} y={T} width={W - L - R} height={H - T - B} className="frame" />
          {(() => { let last = -1e9; return labels.map((l, i) => { const show = xs ? x(i) - last >= 58 : i % every === 0 || i === n - 1; if (show) last = x(i); return show && <g key={i}><path d={`M${x(i)} ${H - B}v5`} className="tick" /><text x={x(i)} y={H - 18} textAnchor="middle">{l}</text></g>; }); })()}
          <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" className="axis">{xLabel}</text>
          <text x={12} y={(T + H - B) / 2} transform={`rotate(-90 12 ${(T + H - B) / 2})`} textAnchor="middle" className="axis">{unit}</text>
          {ref0 && lo < 0 && hi > 0 && <g className="ref0"><line x1={L} x2={W - R} y1={y(0)} y2={y(0)} /><text x={W - R - 4} y={y(0) - 5} textAnchor="end">saturation (SI = 0)</text></g>}
          {mark !== undefined && mark >= 0 && <g className="mark"><line x1={x(mark)} x2={x(mark)} y1={T} y2={H - B} /><text x={x(mark)} y={T + 10} textAnchor={mark > n * 0.8 ? 'end' : 'start'} dx={mark > n * 0.8 ? -6 : 6}>current design</text></g>}
          {series.map((s, k) => <path key={s.name} className={s.cls} style={{ strokeDasharray: DASH[k % DASH.length] ?? 'none', strokeDashoffset: 0 }} d={line(s.values)} />)}
          {n <= 30 && series.map((s, k) => s.values.map((v, i) => <Mark key={s.name + i} k={k} cx={x(i)} cy={y(v)} r={hover === i || mark === i ? 5.2 : 3.4} cls={s.cls} />))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cross" />}
          <rect x={L} y={T} width={W - L - R} height={H - T - B} className="hit" />
        </svg>
        {hover !== null && (
          <div className={`st-tip ${right ? 'r' : 'l'}`} style={{ left: `${(x(hover) / W) * 100}%`, top: `${((T + 6) / H) * 100}%` }} role="status">
            <b>{xLabel} {labels[hover]}</b>
            {series.map(s => <div key={s.name}><i className={`sw ${s.cls}`} style={{ width: 8, height: 8, borderRadius: '50%' }} />{s.name}<span>{fmt(s.values[hover], s.digits ?? digits)} {s.unit ?? unit}</span></div>)}
          </div>
        )}
      </div>
      <figcaption>{series.map((s, k) => <span key={s.name} className="lg"><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><path className={s.cls} style={{ strokeDasharray: DASH[k % DASH.length] ?? 'none', strokeDashoffset: 0 }} d="M0 6H30" /><Mark k={k} cx={15} cy={6} r={3.4} cls={s.cls} /></svg>{s.name}</span>)}</figcaption>
    </figure>
  );
}

export interface SweepChart { title: string; unit: string; series: Series[]; digits?: number }

/** "How does the design scale?" card: one chart per quantity over a swept design variable. */
export function SweepCard({ title, note, xLabel, labels, charts, mark, xs }: { title: string; note: string; xLabel: string; labels: (string | number)[]; charts: SweepChart[]; mark?: number; xs?: number[] }) {
  if (labels.length < 2) return null;
  return (
    <section className="st-card"><h2>{title}</h2><p className="st-note" style={{ marginTop: 0 }}>{note}</p>
      <div className="st-sweep">{charts.map(c => <div key={c.title}><h3>{c.title}</h3><LineChart labels={labels} series={c.series} xLabel={xLabel} unit={c.unit} zero digits={c.digits ?? 2} mark={mark} xs={xs} compact /></div>)}</div>
    </section>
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

/** Loads the example or clears every number, and keeps the previous values for a few seconds so a misclick costs nothing. */
export function ResetButton<T>({ current, defaults, blank, onChange }: { current: T; defaults: T; blank: T; onChange: (v: T) => void }) {
  const [undo, setUndo] = useState<{ v: T; what: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (to: T, what: string) => {
    setUndo({ v: current, what }); onChange({ ...to });
    clearTimeout(timer.current); timer.current = setTimeout(() => setUndo(null), 8000);
  };
  const restore = () => { if (undo) onChange(undo.v); setUndo(null); clearTimeout(timer.current); };
  return (
    <div className="st-reset">
      <div className="st-reset-row">
        <button type="button" className="st-btn" onClick={() => go(defaults, 'Example loaded')} title="Replace the inputs with the example design">Load example</button>
        <button type="button" className="st-btn" onClick={() => go(blank, 'Inputs cleared')} title="Set every number to 0">Clear all</button>
      </div>
      {undo && <div className="st-undo" role="status"><span>{undo.what}</span><button type="button" onClick={restore}>Undo</button></div>}
    </div>
  );
}

/** Shown in place of results until something has been entered. */
export function EmptyState({ onExample, what }: { onExample: () => void; what: string }) {
  return (
    <div className="st-empty">
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M9 10v9" /></svg>
      <h2>No design yet</h2>
      <p>Enter the {what} in the panel on the left and the results appear here as you type. To see how a finished design looks, start from the example.</p>
      <button type="button" className="st-btn primary" id="load-example" onClick={onExample}>Load example</button>
    </div>
  );
}

const PAINT = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'letter-spacing', 'fill-opacity', 'stroke-opacity'];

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
