import { scalingBlocks, type ScaleReport } from '../scaling-report.ts';
/** PDF report for an MVC design. */
import { BRAND } from '../../lib/brand.ts';
import { MUTED, WARN, downloadPdf, f, frame, h, kv } from '../report-kit.ts';
import type { MvcResult } from './model.ts';

export function buildMvcDocument(r: MvcResult, name: string, date = new Date(), scaling?: ScaleReport | null): Record<string, unknown> {
  const c = r.input;
  const inputs: [string, string][] = [
    ['Distillate capacity', `${f(c.capacity, 0)} m³/day`], ['Brine boiling temperature', `${f(c.brineT)} °C`], ['Compressor temperature lift', `${f(c.lift)} K`],
    ['Suction loss', `${f(c.suctionLoss)} K`], ['Isentropic efficiency', f(c.etaIsentropic, 2)], ['Electric efficiency', f(c.etaElectric, 2)],
    ['Compressors in parallel', String(c.compressors)], ['Seawater inlet', `${f(c.seawaterT)} °C`], ['Seawater salinity', `${f(c.feedS * 1000)} g/kg`],
    ['Blowdown salinity', `${f(c.blowdownS * 1000)} g/kg`], ['Minimum approach, pre-heater', `${f(c.minApproach)} K`],
    ['U, evaporator', c.uEvaporator === undefined ? 'correlation' : `${f(c.uEvaporator, 2)} kW/m²K`], ['U, pre-heater', c.uPreheater === undefined ? 'default 3.0 kW/m²K' : `${f(c.uPreheater, 2)} kW/m²K`],
  ];
  const results: [string, string][] = [
    ['Specific energy (electric)', `${f(r.specificEnergy, 2)} kWh/m³`], ['Electric power', `${f(r.electricPower, 0)} kW`], ['Shaft power', `${f(r.shaftPower, 0)} kW`],
    ['Compression ratio', f(r.compressionRatio, 2)], ['Specific work', `${f(r.specificWork, 1)} kJ/kg vapor`], ['Suction volume flow', `${f(r.suctionVolumeFlow, 1)} m³/s (${f(r.volumeFlowPerMachine, 1)} per machine)`],
    ['Discharge', `${f(r.discharge.p, 1)} kPa, ${f(r.discharge.t)} °C (saturation ${f(r.dischargeSat)} °C)`], ['Feed', `${f(r.feed, 2)} kg/s`], ['Recovery', `${f(r.recovery * 100, 1)} %`],
    ['Feed after pre-heater', `${f(r.feedPreheatedT)} °C`], ['Products leave at', `${f(r.productsOutT)} °C`],
    ['Total heat transfer area', `${f(r.totalArea, 0)} m²`], ['Specific area', `${f(r.specificArea, 2)} m² per m³/day`],
  ];
  const e = r.evaporator, p = r.preheater;
  return frame(BRAND, 'MVC design report', name, [
    { text: name || 'MVC design', style: 'title' },
    { text: `${date.toISOString().slice(0, 10)} · ${f(c.capacity, 0)} m³/day · brine ${f(c.brineT)} °C · lift ${f(c.lift)} K`, color: MUTED, margin: [0, 2, 0, 0] },
    ...(r.warnings.length ? [h('Warnings'), { ul: r.warnings, color: WARN }] : []),
    h('Basis and results'),
    { columns: [{ stack: [{ text: 'Inputs', bold: true, margin: [0, 0, 0, 4] }, kv(inputs)], width: '*' }, { stack: [{ text: 'Results', bold: true, margin: [0, 0, 0, 4] }, kv(results)], width: '*' }], columnGap: 24 },
    h('Heat exchangers'),
    kv([
      ['Evaporator duty', `${f(e.duty, 0)} kW`], ['Evaporator: condensing / boiling', `${f(e.tc)} / ${f(e.tb)} °C, ΔT ${f(e.dt, 2)} K`], ['Evaporator U / area', `${f(e.u, 2)} kW/m²K, ${f(e.area, 0)} m²`],
      ['Pre-heater duty', `${f(p.duty, 0)} kW`], ['Pre-heater hot side', `${f(p.hotIn)} to ${f(p.hotOut)} °C`], ['Pre-heater cold side', `${f(p.coldIn)} to ${f(p.coldOut)} °C`], ['Pre-heater LMTD, U, area', `${f(p.lmtd, 2)} K, ${f(p.u, 2)} kW/m²K, ${f(p.area, 0)} m²`],
    ]),
    h('Plant balance'),
    { text: `Mass ${r.balance.mass.toExponential(1)} kg/s · salt ${r.balance.salt.toExponential(1)} kg/s · energy ${r.balance.energy.toExponential(1)} kW (${r.balance.energyPct.toExponential(1)} % of shaft power).`, color: MUTED },
    ...scalingBlocks(scaling),
    h('Basis of the model'),
    { text: 'Single-effect evaporator with one compressor stage and one counter-current pre-heater. Vapor is pure water at the brine temperature minus the boiling point elevation (Sharqawy et al. 2010); compression is isentropic with a lumped efficiency using IAPWS-IF97 steam properties; evaporator U from El-Dessouky and Ettouney (2002). No non-condensable gases, venting, pumps, heat loss or compressor map.', color: MUTED },
  ]);
}

export const exportMvcPdf = (r: MvcResult, name: string, scaling?: ScaleReport | null) => downloadPdf(buildMvcDocument(r, name, new Date(), scaling), 'MVC_Report', name);
