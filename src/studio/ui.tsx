'use client';
/** Small pieces shared by the process workspaces. */
export const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

export function Num({ label, unit, value, onChange, step = 'any', scale = 1, hint, optional }: { label: string; unit: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: string; scale?: number; hint?: string; optional?: boolean }) {
  const shown = value === undefined ? '' : Number((value * scale).toPrecision(8));
  return (
    <label className="st-field">{label}
      <span>
        <input type="number" inputMode="decimal" step={step} value={shown} placeholder={optional ? 'auto' : undefined}
          onChange={e => onChange(e.target.value === '' ? (optional ? undefined : NaN) : Number(e.target.value) / scale)} />
        <i>{unit}</i>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Kpi({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return <div className="st-kpi"><span>{label}</span><b>{value}{unit && <small> {unit}</small>}</b>{sub && <em>{sub}</em>}</div>;
}

export interface Series { name: string; cls: string; values: number[] }

/** Line chart over a category axis (stage or effect number). */
export function LineChart({ labels, series, xLabel, unit = '°C', every = 1 }: { labels: (string | number)[]; series: Series[]; xLabel: string; unit?: string; every?: number }) {
  const W = 560, H = 230, L = 44, R = 12, T = 12, B = 34, n = labels.length;
  const all = series.flatMap(s => s.values);
  const lo = Math.floor(Math.min(...all) / 5) * 5 - 5, hi = Math.ceil(Math.max(...all) / 5) * 5;
  const x = (i: number) => L + ((i + 0.5) / n) * (W - L - R);
  const y = (t: number) => T + (1 - (t - lo) / (hi - lo)) * (H - T - B);
  const step = Math.max(5, Math.ceil((hi - lo) / 8 / 5) * 5);
  const ticks: number[] = []; for (let t = lo; t <= hi; t += step) ticks.push(t);
  return (
    <figure className="st-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.map(s => s.name).join(', ')} by ${xLabel.toLowerCase()}`}>
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {labels.map((l, i) => (i % every === 0 || i === n - 1) && <text key={i} x={x(i)} y={H - 14} textAnchor="middle">{l}</text>)}
        <text x={(L + W - R) / 2} y={H - 1} textAnchor="middle" className="axis">{xLabel}</text>
        <text x={12} y={(T + H - B) / 2} transform={`rotate(-90 12 ${(T + H - B) / 2})`} textAnchor="middle" className="axis">{unit}</text>
        {series.map(s => <path key={s.name} className={s.cls} d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />)}
        {n <= 12 && series.map(s => s.values.map((v, i) => <circle key={s.name + i} cx={x(i)} cy={y(v)} r="3" className={s.cls} />))}
      </svg>
      <figcaption>{series.map(s => <span key={s.name}><i className={`sw ${s.cls}`} />{s.name} </span>)}</figcaption>
    </figure>
  );
}
