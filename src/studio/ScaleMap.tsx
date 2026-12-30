import { WATCH_BAND, boundaryAt, type BoundaryGrid, type ScaleRow } from './scaling.ts';
import { niceScale } from './ui.tsx';

const W = 760, H = 380, L = 56, R = 18, T = 14, B = 46, Y0 = 30, Y1 = 130;

/** Brine temperature against salinity, with the calcium sulfate solubility boundary and the design's operating points. */
export function ScaleMap({ grid, rows, names, xLabel, limit = 0 }: { grid: BoundaryGrid; rows: ScaleRow[]; names: (string | number)[]; xLabel: string; limit?: number }) {
  const sMax = Math.min(120, Math.max(...rows.map(r => r.salinity * 1000)) * 1.25 + 3), sMin = Math.max(30, Math.min(...rows.map(r => r.salinity * 1000)) * 0.75);
  const x = (g: number) => L + (g - sMin) / (sMax - sMin) * (W - L - R), y = (t: number) => H - B - (t - Y0) / (Y1 - Y0) * (H - T - B);
  const clip = (t: number | null) => Math.min(Y1, t ?? Y1);
  const curve = (level: number) => {
    const pts: string[] = [];
    for (let g = Math.ceil(sMin); g <= sMax; g += 1) { const t = boundaryAt(grid, g / 1000, level); if (t) pts.push(`${x(g).toFixed(1)},${y(clip(t.t)).toFixed(1)}`); }
    return pts;
  };
  const c0 = curve(limit), cw = curve(limit - WATCH_BAND);
  const gx = niceScale(sMin, sMax, 6).ticks.filter(g => g >= sMin && g <= sMax), gy = [30, 50, 70, 90, 110, 130];
  const area = (upper: string[], lower: string[]) => upper.length > 1 ? `${upper.join(' ')} ${[...lower].reverse().join(' ')}` : '';
  const top = (pts: string[]) => pts.map(p => `${p.split(',')[0]},${y(Y1)}`);
  const worst = rows.reduce((a, r) => (r.si.Anhydrite > a.si.Anhydrite ? r : a), rows[0]);
  return (
    <figure className="st-map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Brine temperature against salinity with the calcium sulfate saturation boundary">
        {[40, 60, 80, 100, 120].map(t => <line key={`m${t}`} className="grid minor" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}
        {gy.map(t => <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><path className="tk" d={`M${L - 5} ${y(t)}H${L}`} /><text className="tick" x={L - 9} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {gx.map(g => <g key={g}><line className="grid" x1={x(g)} x2={x(g)} y1={T} y2={H - B} /><path className="tk" d={`M${x(g)} ${H - B}v5`} /><text className="tick" x={x(g)} y={H - B + 17} textAnchor="middle">{g}</text></g>)}
        <rect className="frame" x={L} y={T} width={W - L - R} height={H - T - B} />
        {cw.length > 1 && <polygon className="zone watch" points={area(cw, c0.length > 1 ? c0 : top(cw))} />}
        {c0.length > 1 && <polygon className="zone risk" points={area(c0, top(c0))} />}
        {cw.length > 1 && <polyline className="edge watch" points={cw.join(' ')} />}
        {c0.length > 1 && <polyline className="edge risk" points={c0.join(' ')} />}
        {cw.length > 1 && <text className="zlabel" x={+cw[cw.length - 1].split(',')[0] - 6} y={Math.min(+cw[cw.length - 1].split(',')[1] + 16, H - B - 8)} textAnchor="end">SI = {+(limit - WATCH_BAND).toFixed(1)}</text>}
        {c0.length > 1 && <text className="zlabel risk" x={+c0[c0.length - 1].split(',')[0] - 6} y={Math.min(+c0[c0.length - 1].split(',')[1] + 16, H - B - 8)} textAnchor="end">SI = {+limit.toFixed(1)}{limit === 0 ? ', saturated' : ', your limit'}</text>}
        <polyline className="path" points={rows.map(r => `${x(r.salinity * 1000).toFixed(1)},${y(r.tempC).toFixed(1)}`).join(' ')} />
        {rows.map((r, i) => <g key={i}><circle className={`pt${r === worst ? ' worst' : ''}`} cx={x(r.salinity * 1000)} cy={y(r.tempC)} r={r === worst ? 5.5 : 4}><title>{`${typeof names[i] === 'number' ? `${xLabel} ${names[i]}` : names[i]}: ${r.tempC.toFixed(1)} °C, ${(r.salinity * 1000).toFixed(1)} g/kg, SI ${Math.max(r.si.Gypsum, r.si.Anhydrite).toFixed(2)}`}</title></circle></g>)}
        {[0, rows.length - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => <text key={i} className="plabel" x={x(rows[i].salinity * 1000)} y={y(rows[i].tempC) + (i === 0 ? -10 : 18)} textAnchor="middle">{typeof names[i] === 'number' ? `${xLabel} ${names[i]}` : names[i]}</text>)}
        <text className="axis" x={(L + W - R) / 2} y={H - 6} textAnchor="middle">Brine salinity, g/kg</text>
        <text className="axis" transform={`translate(14 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle">Brine temperature, °C</text>
      </svg>
      <figcaption>Red: calcium sulfate above your accepted SI. Amber: within 0.3 of it. Dots are the design's operating points, the largest is the closest to the boundary. Higher temperature or more concentrated brine moves a point up or to the right, toward the boundary.</figcaption>
    </figure>
  );
}
