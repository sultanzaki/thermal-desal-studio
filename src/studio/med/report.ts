/** PDF report for a MED design (A4 landscape). Pure document builder plus an on-demand pdfmake loader. */
import { BRAND } from '../../lib/brand.ts';
import type { MedResult } from './model.ts';

const NAVY = '#0b2f55', BLUE = '#197fae', GRID = '#d3e0ec', MUTED = '#60717e', WARN = '#6b4a00';
const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-');
const LAYOUT = {
  hLineWidth: (i: number, n: { table: { body: unknown[] } }) => (i === 1 ? 1 : i === 0 || i === n.table.body.length ? 0.5 : 0.2),
  vLineWidth: () => 0, hLineColor: (i: number) => (i === 1 ? BLUE : GRID),
  paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3,
  fillColor: (row: number) => (row === 0 ? '#e9f3fd' : row % 2 === 0 ? '#f8fbfe' : null),
};
const th = (t: string, align = 'right') => ({ text: t, bold: true, fontSize: 8, color: NAVY, alignment: align });
const td = (t: string | number, align = 'right') => ({ text: String(t), alignment: align });
const h = (t: string) => ({ text: t, style: 'h', margin: [0, 14, 0, 6] });

export function buildMedDocument(r: MedResult, name: string, date = new Date()): Record<string, unknown> {
  const c = r.input;
  const inputs: [string, string][] = [
    ['Distillate capacity', `${f(c.capacity, 0)} m³/day`], ['Effects', String(c.effects)],
    ['Feed arrangement', c.feedMode === 'parallel' ? 'Parallel feed' : 'Forward feed'], ['Heating steam', `${f(c.steamT)} °C`],
    ['Top brine temperature', `${f(c.tbt)} °C`], ['Last effect vapor', `${f(c.lastVaporT)} °C`], ['Seawater inlet', `${f(c.seawaterT)} °C`],
    ['Cooling water outlet / feed', `${f(c.coolingOutT)} °C`], ['Loss between effects', `${f(c.lineLoss)} K`],
    ['Seawater salinity', `${f(c.feedS * 1000)} g/kg`], ['Blowdown salinity limit', `${f(c.blowdownS * 1000)} g/kg`],
    ['U, effects', c.uEffect === undefined ? 'correlation' : `${f(c.uEffect, 2)} kW/m²K`], ['U, final condenser', c.uCondenser === undefined ? 'correlation' : `${f(c.uCondenser, 2)} kW/m²K`],
  ];
  const results: [string, string][] = [
    ['GOR', f(r.gor, 2)], ['Performance ratio', f(r.performanceRatio, 2)], ['Heating steam', `${f(r.steam, 2)} kg/s (${f(r.steam * 3.6)} t/h)`],
    ['Heat input', `${f(r.steamDuty / 1000, 2)} MW`], ['Specific thermal energy', `${f(r.specificEnergy)} kWh/m³`],
    ['Seawater feed', `${f(r.feed, 1)} kg/s`], ['Recovery', `${f(r.recovery * 100, 1)} %`], ['Cooling seawater', `${f(r.cooling, 0)} kg/s`],
    ['Blowdown', `${f(r.blowdown, 1)} kg/s at ${f(r.blowdownT)} °C`], ['Total heat transfer area', `${f(r.totalArea, 0)} m²`], ['Specific area', `${f(r.specificArea, 2)} m² per m³/day`],
  ];
  const kv = (rows: [string, string][]) => ({
    table: { widths: ['*', 'auto'], body: rows.map(([k, v]) => [{ text: k, color: MUTED }, { text: v, alignment: 'right', bold: true }]) },
    layout: { ...LAYOUT, fillColor: (row: number) => (row % 2 === 1 ? '#f8fbfe' : null), hLineWidth: () => 0.2 },
  });
  const head = ['Effect', 'Vapor °C', 'Brine °C', 'BPE K', 'Heating °C', 'ΔT K', 'Feed kg/s', 'Brine out kg/s', 'g/kg', 'Vapor kg/s', 'Duty kW', 'U', 'Area m²'];
  const effects = {
    table: {
      headerRows: 1, widths: ['auto', ...Array(12).fill('*')],
      body: [head.map((t, i) => th(t, i ? 'right' : 'left')), ...r.effects.map(e => [td(e.i, 'left'), td(f(e.tv)), td(f(e.tb)), td(f(e.bpe, 2)), td(f(e.tc)), td(f(e.dt, 2)), td(f(e.feed, 2)), td(f(e.brineOut, 2)), td(f(e.salinity * 1000)), td(f(e.vapor, 3)), td(f(e.duty, 0)), td(f(e.u, 2)), td(f(e.area, 0))]),
        [{ text: `Final condenser ${f(r.condenser.tc)} °C, LMTD ${f(r.condenser.lmtd, 2)} K`, colSpan: 10, bold: true }, ...Array(9).fill(''), td(f(r.condenser.duty, 0)), td(f(r.condenser.u, 2)), td(f(r.condenser.area, 0))]],
    },
    layout: LAYOUT, fontSize: 8,
  };
  return {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [36, 54, 36, 40],
    info: { title: `${BRAND}: MED report, ${name}`, author: BRAND },
    defaultStyle: { fontSize: 9, color: '#243442' },
    styles: { h: { fontSize: 12, bold: true, color: NAVY }, title: { fontSize: 20, bold: true, color: NAVY } },
    header: { margin: [36, 22, 36, 0], columns: [{ text: BRAND, color: BLUE, bold: true, fontSize: 9 }, { text: 'MED design report', alignment: 'right', color: MUTED, fontSize: 9 }] },
    footer: (page: number, pages: number) => ({ margin: [36, 0, 36, 0], columns: [{ text: `Screening calculation, not a performance guarantee.`, color: MUTED, fontSize: 8 }, { text: `${page} / ${pages}`, alignment: 'right', color: MUTED, fontSize: 8 }] }),
    content: [
      { text: name || 'MED design', style: 'title' },
      { text: `${date.toISOString().slice(0, 10)} · ${f(c.capacity, 0)} m³/day · ${c.effects} effects · ${c.feedMode === 'parallel' ? 'parallel' : 'forward'} feed`, color: MUTED, margin: [0, 2, 0, 0] },
      ...(r.warnings.length ? [h('Warnings'), { ul: r.warnings, color: WARN }] : []),
      h('Basis and results'),
      { columns: [{ stack: [{ text: 'Inputs', bold: true, margin: [0, 0, 0, 4] }, kv(inputs)], width: '*' }, { stack: [{ text: 'Results', bold: true, margin: [0, 0, 0, 4] }, kv(results)], width: '*' }], columnGap: 24 },
      { text: '', pageBreak: 'after' },
      h('Effects'), effects,
      h('Plant balance'),
      { text: `Mass ${r.balance.mass.toExponential(1)} kg/s · salt ${r.balance.salt.toExponential(1)} kg/s · energy ${r.balance.energy.toExponential(1)} kW (${r.balance.energyPct.toExponential(1)} % of heat input).`, color: MUTED },
      h('Basis of the model'),
      { text: 'Fixed temperature profile with equal vapor steps; salt, mass and energy balance per effect; distillate flash boxes; seawater properties after Sharqawy et al. (2010) and Nayar et al. (2016); steam properties from IAPWS-IF97; heat transfer coefficients after El-Dessouky and Ettouney (2002) unless set by the user. No feed pre-heaters, non-condensable gases, entrainment or pumping power.', color: MUTED },
    ],
  };
}

async function loadScript(src: string) {
  await new Promise<void>((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => bad(new Error(`Could not load ${src}`)); document.head.appendChild(s); });
}

export async function exportMedPdf(r: MedResult, name: string) {
  const w = window as unknown as { pdfMake?: { createPdf: (d: unknown) => { download: (n: string) => void } } };
  if (!w.pdfMake?.createPdf) { await loadScript('/vendor/pdfmake/pdfmake.min.js'); await loadScript('/vendor/pdfmake/vfs_fonts.js'); }
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const slug = (name || 'project').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'project';
  w.pdfMake!.createPdf(buildMedDocument(r, name)).download(`MED_Report_${slug}_${day}.pdf`);
}
