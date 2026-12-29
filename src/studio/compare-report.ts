/** PDF report for the process comparison. */
import { BRAND } from '../lib/brand.ts';
import type { CompareInput, CompareRow } from './compare.ts';
import { PROCESSES } from './model.ts';
import { LAYOUT, MUTED, downloadPdf, f, frame, h, td, th } from './report-kit.ts';

export function buildCompareDocument(rows: CompareRow[], c: CompareInput, name: string, date = new Date()): Record<string, unknown> {
  const head = ['Process', 'GOR', 'Heat kWh(th)/m³', 'Electricity kWh/m³', 'Energy cost USD/m³', 'Specific area m²/(m³/day)', 'Warnings'];
  const body = rows.map(r => r.ok
    ? [td(PROCESSES[r.process].label, 'left'), td(r.gor === null ? '-' : f(r.gor, 2)), td(f(r.thermal, 1)), td(f(r.electric, 1)), td(f(r.energyCost, 2)), td(f(r.specificArea, 2)), td(r.warnings)]
    : [td(PROCESSES[r.process].label, 'left'), { text: r.error ?? 'Cannot be calculated', colSpan: 6, color: '#8a1f11' }, '', '', '', '', '']);
  return frame(BRAND, 'Process comparison', name, [
    { text: name || 'Process comparison', style: 'title' },
    { text: `${date.toISOString().slice(0, 10)} · ${f(c.capacity, 0)} m³/day · heat ${f(c.heatPrice, 0)} USD/MWh(th) · electricity ${f(c.elecPrice, 0)} USD/MWh · auxiliary ${f(c.auxElec, 1)} kWh/m³`, color: MUTED, margin: [0, 2, 0, 0] },
    h('Results'),
    { table: { headerRows: 1, widths: ['auto', ...Array(6).fill('*')], body: [head.map((t, i) => th(t, i ? 'right' : 'left')), ...body] }, layout: LAYOUT },
    h('How to read this'),
    { text: 'Each process is calculated from its own saved inputs; only the capacity is common. Energy cost covers heat and compressor electricity at the prices above. Capital cost, chemicals, labour, and pumping power (unless entered as auxiliary electricity) are not included, so the ranking is an energy ranking, not a total water cost. Heat and electricity are not interchangeable: the thermal processes need a steam source, and MVC needs only power.', color: MUTED },
  ]);
}

export const exportComparePdf = (rows: CompareRow[], c: CompareInput, name: string) => downloadPdf(buildCompareDocument(rows, c, name), 'Comparison', name);
