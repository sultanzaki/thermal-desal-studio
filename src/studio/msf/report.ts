import { scalingBlocks, type ScaleReport } from '../scaling-report.ts';
/** PDF report for an MSF design. */
import { BRAND } from '../../lib/brand.ts';
import { LAYOUT, MUTED, WARN, downloadPdf, f, frame, h, kv, td, th } from '../report-kit.ts';
import type { MsfResult } from './model.ts';

export function buildMsfDocument(r: MsfResult, name: string, date = new Date(), scaling?: ScaleReport | null): Record<string, unknown> {
  const c = r.input;
  const inputs: [string, string][] = [
    ['Distillate capacity', `${f(c.capacity, 0)} m³/day`], ['Stages (recovery + reject)', `${c.stages} (${c.recoveryStages} + ${c.stages - c.recoveryStages})`],
    ['Heating steam', `${f(c.steamT)} °C`], ['Top brine temperature', `${f(c.tbt)} °C`], ['Last stage brine', `${f(c.lastBrineT)} °C`],
    ['Seawater inlet', `${f(c.seawaterT)} °C`], ['Makeup / seawater outlet', `${f(c.feedT)} °C`], ['Loss between flash and tubes', `${f(c.lineLoss)} K`],
    ['Non-equilibrium allowance', c.nea ? 'included' : 'not included'], ['Seawater salinity', `${f(c.feedS * 1000)} g/kg`], ['Blowdown salinity limit', `${f(c.blowdownS * 1000)} g/kg`],
    ['U, stage condensers', c.uStage === undefined ? 'correlation' : `${f(c.uStage, 2)} kW/m²K`], ['U, brine heater', c.uHeater === undefined ? 'correlation' : `${f(c.uHeater, 2)} kW/m²K`],
  ];
  const results: [string, string][] = [
    ['GOR', f(r.gor, 2)], ['Performance ratio', f(r.performanceRatio, 2)], ['Heating steam', `${f(r.steam, 2)} kg/s (${f(r.steam * 3.6)} t/h)`],
    ['Heat input', `${f(r.heater.duty / 1000, 2)} MW`], ['Specific thermal energy', `${f(r.specificEnergy)} kWh/m³`],
    ['Recycle brine', `${f(r.recycle, 0)} kg/s (${f(r.recycleRatio, 1)} × distillate)`], ['Makeup', `${f(r.feed, 1)} kg/s`], ['Recovery', `${f(r.recovery * 100, 1)} %`],
    ['Cooling seawater', `${f(r.cooling, 0)} kg/s`], ['Blowdown', `${f(r.blowdown, 1)} kg/s at ${f(r.blowdownT)} °C`],
    ['Total heat transfer area', `${f(r.totalArea, 0)} m²`], ['Specific area', `${f(r.specificArea, 2)} m² per m³/day`],
  ];
  const head = ['Stage', 'Section', 'Brine °C', 'Vapor °C', 'BPE K', 'NEA K', 'Cond. °C', 'Salinity g/kg', 'Vapor kg/s', 'Duty kW', 'Tube in', 'Tube out', 'LMTD K', 'U', 'Area m²'];
  const stages = {
    table: {
      headerRows: 1, widths: ['auto', 'auto', ...Array(13).fill('*')],
      body: [head.map((t, i) => th(t, i > 1 ? 'right' : 'left')),
        ...r.stages.map(s => [td(s.i, 'left'), td(s.section === 'recovery' ? 'Recovery' : 'Reject', 'left'), td(f(s.tb)), td(f(s.tv)), td(f(s.bpe, 2)), td(f(s.nea, 2)), td(f(s.tc)), td(f(s.salinity * 1000)), td(f(s.vapor, 2)), td(f(s.duty, 0)), td(f(s.tubeIn)), td(f(s.tubeOut)), td(f(s.lmtd, 2)), td(f(s.u, 2)), td(f(s.area, 0))]),
        [{ text: `Brine heater, steam ${f(c.steamT)} °C`, colSpan: 9, bold: true }, ...Array(8).fill(''), td(f(r.heater.duty, 0)), td(f(r.heater.tin)), td(f(r.heater.tout)), td(f(r.heater.lmtd, 2)), td(f(r.heater.u, 2)), td(f(r.heater.area, 0))]],
    },
    layout: LAYOUT, fontSize: 7.5,
  };
  return frame(BRAND, 'MSF design report', name, [
    { text: name || 'MSF design', style: 'title' },
    { text: `${date.toISOString().slice(0, 10)} · ${f(c.capacity, 0)} m³/day · ${c.stages} stages · brine recirculation`, color: MUTED, margin: [0, 2, 0, 0] },
    ...(r.warnings.length ? [h('Warnings'), { ul: r.warnings, color: WARN }] : []),
    h('Basis and results'),
    { columns: [{ stack: [{ text: 'Inputs', bold: true, margin: [0, 0, 0, 4] }, kv(inputs)], width: '*' }, { stack: [{ text: 'Results', bold: true, margin: [0, 0, 0, 4] }, kv(results)], width: '*' }], columnGap: 24 },
    { text: '', pageBreak: 'after' },
    h('Stages'), stages,
    h('Plant balance'),
    { text: `Mass ${r.balance.mass.toExponential(1)} kg/s · salt ${r.balance.salt.toExponential(1)} kg/s · energy ${r.balance.energy.toExponential(1)} kW (${r.balance.energyPct.toExponential(1)} % of heat input).`, color: MUTED },
    ...scalingBlocks(scaling),
    h('Basis of the model'),
    { text: 'Brine-recirculation MSF with equal brine temperature steps; per-stage flash with boiling point elevation and non-equilibrium allowance (El-Dessouky and Ettouney, 2002); distillate flash boxes; seawater properties after Sharqawy et al. (2010) and Nayar et al. (2016); steam properties from IAPWS-IF97. No once-through arrangement, non-condensable gases, venting or pumping power.', color: MUTED },
  ]);
}

export const exportMsfPdf = (r: MsfResult, name: string, scaling?: ScaleReport | null) => downloadPdf(buildMsfDocument(r, name, new Date(), scaling), 'MSF_Report', name);
