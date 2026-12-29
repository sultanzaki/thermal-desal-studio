import { scalingBlocks, type ScaleReport } from '../scaling-report.ts';
/** PDF report for a MED design (A4 landscape). Pure document builder plus an on-demand pdfmake loader. */
import { BRAND } from '../../lib/brand.ts';
import { LAYOUT, MUTED, WARN, downloadPdf, f, frame, h, kv, td, th } from '../report-kit.ts';
import type { MedResult } from './model.ts';

/** Optional additions used by the MED-TVC report: the same effects table with an ejector section and different headline results. */
export interface MedReportExtras { title: string; inputs: [string, string][]; results: [string, string][]; blocks: unknown[]; basis: string; warnings: string[] }

export function buildMedDocument(r: MedResult, name: string, date = new Date(), x?: MedReportExtras, scaling?: ScaleReport | null): Record<string, unknown> {
  const c = r.input;
  const inputs: [string, string][] = [
    ['Distillate capacity', `${f(c.capacity, 0)} m³/day`], ['Effects', String(c.effects)],
    ['Feed arrangement', c.feedMode === 'parallel' ? 'Parallel feed' : 'Forward feed'], ['Heating steam', `${f(c.steamT)} °C`],
    ['Top brine temperature', `${f(c.tbt)} °C`], ['Last effect vapor', `${f(c.lastVaporT)} °C`], ['Seawater inlet', `${f(c.seawaterT)} °C`],
    ['Cooling water outlet / feed', `${f(c.coolingOutT)} °C`], ['Loss between effects', `${f(c.lineLoss)} K`],
    ['Seawater salinity', `${f(c.feedS * 1000)} g/kg`], ['Blowdown salinity limit', `${f(c.blowdownS * 1000)} g/kg`],
    ['U, effects', c.uEffect === undefined ? 'correlation' : `${f(c.uEffect, 2)} kW/m²K`], ['U, final condenser', c.uCondenser === undefined ? 'correlation' : `${f(c.uCondenser, 2)} kW/m²K`],
  ];
  const results: [string, string][] = x?.results ?? [
    ['GOR', f(r.gor, 2)], ['Performance ratio', f(r.performanceRatio, 2)], ['Heating steam', `${f(r.steam, 2)} kg/s (${f(r.steam * 3.6)} t/h)`],
    ['Heat input', `${f(r.steamDuty / 1000, 2)} MW`], ['Specific thermal energy', `${f(r.specificEnergy)} kWh/m³`],
    ['Seawater feed', `${f(r.feed, 1)} kg/s`], ['Recovery', `${f(r.recovery * 100, 1)} %`], ['Cooling seawater', `${f(r.cooling, 0)} kg/s`],
    ['Blowdown', `${f(r.blowdown, 1)} kg/s at ${f(r.blowdownT)} °C`], ['Total heat transfer area', `${f(r.totalArea, 0)} m²`], ['Specific area', `${f(r.specificArea, 2)} m² per m³/day`],
  ];
  const head = ['Effect', 'Vapor °C', 'Brine °C', 'BPE K', 'Heating °C', 'ΔT K', 'Feed kg/s', 'Brine out kg/s', 'g/kg', 'Vapor kg/s', 'Duty kW', 'U', 'Area m²'];
  const effects = {
    table: {
      headerRows: 1, widths: ['auto', ...Array(12).fill('*')],
      body: [head.map((t, i) => th(t, i ? 'right' : 'left')), ...r.effects.map(e => [td(e.i, 'left'), td(f(e.tv)), td(f(e.tb)), td(f(e.bpe, 2)), td(f(e.tc)), td(f(e.dt, 2)), td(f(e.feed, 2)), td(f(e.brineOut, 2)), td(f(e.salinity * 1000)), td(f(e.vapor, 3)), td(f(e.duty, 0)), td(f(e.u, 2)), td(f(e.area, 0))]),
        [{ text: `Final condenser ${f(r.condenser.tc)} °C, LMTD ${f(r.condenser.lmtd, 2)} K`, colSpan: 10, bold: true }, ...Array(9).fill(''), td(f(r.condenser.duty, 0)), td(f(r.condenser.u, 2)), td(f(r.condenser.area, 0))]],
    },
    layout: LAYOUT, fontSize: 8,
  };
  inputs.push(...(x?.inputs ?? []));
  const warnings = x?.warnings ?? r.warnings;
  return frame(BRAND, x?.title ?? 'MED design report', name, [
      { text: name || (x?.title ?? 'MED design'), style: 'title' },
      { text: `${date.toISOString().slice(0, 10)} · ${f(c.capacity, 0)} m³/day · ${c.effects} effects · ${c.feedMode === 'parallel' ? 'parallel' : 'forward'} feed`, color: MUTED, margin: [0, 2, 0, 0] },
      ...(warnings.length ? [h('Warnings'), { ul: warnings, color: WARN }] : []),
      h('Basis and results'),
      { columns: [{ stack: [{ text: 'Inputs', bold: true, margin: [0, 0, 0, 4] }, kv(inputs)], width: '*' }, { stack: [{ text: 'Results', bold: true, margin: [0, 0, 0, 4] }, kv(results)], width: '*' }], columnGap: 24 },
      { text: '', pageBreak: 'after' },
      ...(x?.blocks ?? []),
      h('Effects'), effects,
      h('Plant balance'),
      { text: `Mass ${r.balance.mass.toExponential(1)} kg/s · salt ${r.balance.salt.toExponential(1)} kg/s · energy ${r.balance.energy.toExponential(1)} kW (${r.balance.energyPct.toExponential(1)} % of heat input).`, color: MUTED },
      ...scalingBlocks(scaling),
      h('Basis of the model'),
      { text: (x?.basis ?? '') + 'Fixed temperature profile with equal vapor steps; salt, mass and energy balance per effect; distillate flash boxes; seawater properties after Sharqawy et al. (2010) and Nayar et al. (2016); steam properties from IAPWS-IF97; heat transfer coefficients after El-Dessouky and Ettouney (2002) unless set by the user. No feed pre-heaters, non-condensable gases, entrainment or pumping power.', color: MUTED },
  ]);
}

export const exportMedPdf = (r: MedResult, name: string, scaling?: ScaleReport | null) => downloadPdf(buildMedDocument(r, name, new Date(), undefined, scaling), 'MED_Report', name);
