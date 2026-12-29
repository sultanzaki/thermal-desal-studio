import { FORMULA, mineralLabel, ION_KEYS, MINERALS, WATCH_BAND, boundaryAt, brucitVerdict, caSO4Verdict, type BoundaryGrid, type ScaleFeed, type ScaleRow } from './scaling.ts';
import { LAYOUT, MUTED, WARN, f, h, td, th } from './report-kit.ts';

export interface ScaleReport { rows: ScaleRow[]; boundary?: BoundaryGrid; feed: ScaleFeed; /** accepted calcium sulfate SI */ limit?: number; /** column heading, "Effect" or "Stage" */ xLabel: string }

/** Static version of the temperature-salinity map, with inline styles because the PDF has no stylesheet. */
export function scaleMapSvg(boundary: BoundaryGrid, rows: ScaleRow[], labels: string[], limit = 0): string {
  const W = 700, H = 330, L = 50, R = 14, T = 10, B = 40, Y0 = 30, Y1 = 130;
  const g = rows.map(r => r.salinity * 1000);
  const sMax = Math.min(120, Math.max(...g) * 1.25 + 3), sMin = Math.max(30, Math.min(...g) * 0.75);
  const x = (v: number) => (L + (v - sMin) / (sMax - sMin) * (W - L - R)).toFixed(1), y = (t: number) => (H - B - (t - Y0) / (Y1 - Y0) * (H - T - B)).toFixed(1);
  const curve = (level: number) => { const p: string[] = []; for (let s = Math.ceil(sMin); s <= sMax; s++) { const b = boundaryAt(boundary, s / 1000, level); if (b) p.push(`${x(s)},${y(Math.min(Y1, b.t))}`); } return p; };
  const c0 = curve(limit), cw = curve(limit - WATCH_BAND), top = (p: string[]) => p.map(q => `${q.split(',')[0]},${y(Y1)}`);
  const poly = (up: string[], lo: string[], fill: string) => up.length > 1 ? `<polygon points="${up.join(' ')} ${[...lo].reverse().join(' ')}" fill="${fill}"/>` : '';
  const step = sMax - sMin > 40 ? 20 : 10, ticks: number[] = []; for (let s = Math.ceil(sMin / step) * step; s <= sMax; s += step) ticks.push(s);
  const worst = rows.reduce((a, r) => (r.si.Anhydrite > a.si.Anhydrite ? r : a), rows[0]);
  const txt = (s: string, px: number | string, py: number | string, size = 9, anchor = 'start', fill = '#324a5e', bold = false) => `<text x="${px}" y="${py}" font-size="${size}" text-anchor="${anchor}" fill="${fill}"${bold ? ' font-weight="bold"' : ''}>${s}</text>`;
  const ends = [0, rows.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + [30, 50, 70, 90, 110, 130].map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#e6edf5"/>${txt(String(t), L - 6, +y(t) + 3, 9, 'end')}`).join('')
    + ticks.map(s => `<line x1="${x(s)}" x2="${x(s)}" y1="${T}" y2="${H - B}" stroke="#e6edf5"/>${txt(String(s), x(s), H - B + 13, 9, 'middle')}`).join('')
    + poly(cw, c0.length > 1 ? c0 : top(cw), '#fbefd2') + poly(c0, top(c0), '#f8e1e1')
    + (cw.length > 1 ? `<polyline points="${cw.join(' ')}" fill="none" stroke="#d79a1d" stroke-width="1.4" stroke-dasharray="4 3"/>` : '')
    + (c0.length > 1 ? `<polyline points="${c0.join(' ')}" fill="none" stroke="#d64545" stroke-width="1.4"/>` : '')
    + (cw.length > 1 ? txt(`SI = ${+(limit - WATCH_BAND).toFixed(1)}`, +cw[cw.length - 1].split(',')[0] - 4, Math.min(+cw[cw.length - 1].split(',')[1] + 13, H - B - 6), 9, 'end', '#a67200', true) : '')
    + (c0.length > 1 ? txt(limit === 0 ? 'SI = 0, saturated' : `SI = ${+limit.toFixed(1)}, your limit`, +c0[c0.length - 1].split(',')[0] - 4, Math.min(+c0[c0.length - 1].split(',')[1] + 13, H - B - 6), 9, 'end', '#d64545', true) : '')
    + `<polyline points="${rows.map(r => `${x(r.salinity * 1000)},${y(r.tempC)}`).join(' ')}" fill="none" stroke="#7d8da0" stroke-width="1.3"/>`
    + rows.map(r => `<circle cx="${x(r.salinity * 1000)}" cy="${y(r.tempC)}" r="${r === worst ? 4.5 : 3.2}" fill="${r === worst ? '#197fae' : '#0b2f55'}"/>`).join('')
    + ends.map(i => txt(labels[i], x(rows[i].salinity * 1000), +y(rows[i].tempC) + (i === 0 ? -8 : 15), 9, 'middle', '#0b2f55', true)).join('')
    + txt('Brine salinity, g/kg', (L + W - R) / 2, H - 4, 10, 'middle', '#324a5e', true)
    + `<text transform="translate(11 ${(T + H - B) / 2}) rotate(-90)" font-size="10" text-anchor="middle" fill="#324a5e" font-weight="bold">Brine temperature, °C</text></svg>`;
}

/** The scale formation section of a report; empty when the check was not run for the current design. */
function margin(s: ScaleReport, v: ReturnType<typeof caSO4Verdict>, limit: number): string {
  const one = (level: number, what: string) => { const b = s.boundary && boundaryAt(s.boundary, v.row.salinity, level); return b ? `${b.open ? 'more than ' : ''}${f(Math.max(0, b.t - v.row.tempC), 0)} °C to ${what}` : 'n/a'; };
  return `${one(limit - WATCH_BAND, `the SI = ${+(limit - WATCH_BAND).toFixed(1)} line`)}, ${one(limit, `SI = ${+limit.toFixed(1)}`)}, at the same salinity`;
}

export function scalingBlocks(s?: ScaleReport | null): unknown[] {
  if (!s || !s.rows.length) return [];
  const limit = s.limit ?? 0, v = caSO4Verdict(s.rows, limit), bv = brucitVerdict(s.rows), degassed = s.feed.carbonate === 'degassed';
  const verdict = v.status === 'ok' ? 'Calcium sulfate stays below the accepted limit.' : v.status === 'watch' ? 'Calcium sulfate comes close to the accepted limit (within 0.3).' : 'Calcium sulfate is above the accepted limit.';
  const water = s.feed.ions ? `Feed water: user analysis (${ION_KEYS.map(k => `${k} ${f(s.feed.ions![k], 0)}`).join(', ')} mg/kg), alkalinity ${f(s.feed.alkalinity, 2)} meq/kg, pH ${f(s.feed.pH, 1)}.` : `Feed water: standard seawater scaled to the feed salinity (alkalinity ${f(s.feed.alkalinity, 2)} meq/kg, pH ${f(s.feed.pH, 1)}).`;
  const carbonate = degassed ? `Carbonate system: CO\u2082 removed down to log10 pCO\u2082 ${f(s.feed.logPCO2 ?? -3.4, 1)} atm at every point (upper end for pH and alkaline scale).` : 'Carbonate system: closed, no CO\u2082 loss.';
  const body = s.rows.map(r => [td(r.label, 'left'), td(f(r.tempC)), td(f(r.salinity * 1000)), td(f(r.ionicStrength, 2)), td(f(r.pH, 2)), ...MINERALS.map(m => td(f(r.si[m], 2)))]);
  const stack = (t: string, color?: string) => ({ text: t, color, margin: [0, 0, 0, 4] });
  return [
    { ...h('Scale formation (PHREEQC)'), pageBreak: 'before', margin: [0, 0, 0, 6] },
    stack(`${verdict} Highest SI ${f(v.si, 2)} in ${mineralLabel(v.phase)} at ${v.row.label}, ${f(v.row.tempC, 0)} \u00b0C and ${f(v.row.salinity * 1000, 1)} g/kg; accepted limit SI ${f(limit, 1)}.`, v.status === 'ok' ? undefined : WARN),
    ...(degassed ? [stack(`Magnesium hydroxide, degassed case: highest SI ${f(bv.si, 2)} at ${bv.row.label} (${f(bv.row.tempC, 0)} \u00b0C, pH ${f(bv.row.pH, 1)}) \u2013 ${bv.status === 'ok' ? 'undersaturated' : bv.status === 'watch' ? 'close to saturation' : 'supersaturated'}.`, bv.status === 'ok' ? undefined : WARN)] : []),
    ...(s.boundary ? [{ svg: scaleMapSvg(s.boundary, s.rows, s.rows.map(r => r.label), limit), width: 480, margin: [0, 2, 0, 2] }, { text: `Dots are the operating points of this design on the calcium sulfate solubility map (red: above the accepted SI; amber: within 0.3 of it). Margin at the closest point: ${margin(s, v, limit)}.`, color: MUTED, fontSize: 8, margin: [0, 0, 0, 6] }] : []),
    { ...(s.rows.length > 10 ? { pageBreak: 'before' } : {}), table: { headerRows: 1, widths: ['auto', ...Array(9).fill('*')], body: [[th(s.xLabel, 'left'), th('Brine \u00b0C'), th('g/kg'), th('I mol/kg'), th('pH'), ...MINERALS.map(m => th(`SI ${m.toLowerCase()}\n${FORMULA[m]}`))], ...body] }, layout: LAYOUT, fontSize: 8 },
    { text: 'Phases: gypsum CaSO\u2084\u00b72H\u2082O and anhydrite CaSO\u2084 (calcium sulfate scale), calcite and aragonite CaCO\u2083 (carbonate scale), brucite Mg(OH)\u2082 (magnesium hydroxide, alkaline scale).', fontSize: 8, color: '#51657a', margin: [0, 4, 0, 0] },
    { text: `${water} ${carbonate} Concentrated to each salinity with all ions scaling together, set up at 25 \u00b0C and heated; PHREEQC with the Pitzer database (pitzer.dat). SI < 0 undersaturated, SI > 0 supersaturated. Calcium sulfate sets the main verdict; calcite and aragonite are supersaturated in seawater at 25 \u00b0C and are shown for information. Thermodynamic screen only: kinetics, tube-wall temperature, calcium sulfate hemihydrate, silica and other minor scales are not modelled, antiscalant enters only through the accepted SI, and no comparison with plant data has been made.`, color: MUTED, fontSize: 8, margin: [0, 6, 0, 0] },
  ];
}
