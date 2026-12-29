import { scalingBlocks, type ScaleReport } from '../scaling-report.ts';
/** PDF report for a MED-TVC design: the MED report with an ejector section and the thermocompressor headline results. */
import { buildMedDocument } from '../med/report.ts';
import { downloadPdf, f, h, kv, MUTED } from '../report-kit.ts';
import type { TvcResult } from './model.ts';

export function adjustedMed(r: TvcResult) {
  const m = r.med;
  return { ...m, steam: r.heatingSteam, cooling: r.condenser.cooling, coolingReject: r.condenser.coolingReject, condenser: { ...m.condenser, duty: r.condenser.duty, area: r.condenser.area },
    totalArea: r.totalArea, gor: r.gor, performanceRatio: r.performanceRatio, specificEnergy: r.specificEnergy };
}

export function buildTvcDocument(r: TvcResult, name: string, date = new Date(), scaling?: ScaleReport | null): Record<string, unknown> {
  const c = r.input, e = r.ejector;
  const results: [string, string][] = [
    ['GOR (distillate per motive steam)', f(r.gor, 2)], ['GOR of the same plant without ejector', f(r.gorMed, 2)], ['Performance ratio', f(r.performanceRatio, 2)],
    ['Motive steam', `${f(r.motive, 2)} kg/s (${f(r.motive * 3.6)} t/h)`], ['Entrained vapor', `${f(r.entrained, 2)} kg/s`], ['Heating steam to effect 1', `${f(r.heatingSteam, 2)} kg/s`],
    ['Motive steam heat', `${f(r.motiveDuty / 1000, 2)} MW`], ['Specific thermal energy', `${f(r.specificEnergy)} kWh/m³`],
    ['Seawater feed', `${f(r.med.feed, 1)} kg/s`], ['Cooling seawater', `${f(r.condenser.cooling, 0)} kg/s`], ['Total heat transfer area', `${f(r.totalArea, 0)} m²`], ['Specific area', `${f(r.specificArea, 2)} m² per m³/day`],
  ];
  const ejector: [string, string][] = [
    ['Motive pressure', `${f(r.pMotive, 0)} kPa`], ['Suction pressure (last effect)', `${f(r.pSuction, 2)} kPa`], ['Discharge pressure (heating steam)', `${f(r.pDischarge, 2)} kPa`],
    ['Expansion ratio', f(e.expansionRatio, 1)], ['Compression ratio', f(e.compressionRatio, 2)], ['Entrainment ratio', f(e.entrainmentRatio, 3)],
    ['Nozzle exit velocity', `${f(e.nozzleVelocity, 0)} m/s`], ['Discharge temperature', `${f(e.dischargeT)} °C (${f(e.superheat)} K superheat)`],
    ['Efficiencies nozzle, mixing, diffuser', `${f(c.etaNozzle, 2)}, ${f(c.etaMixing, 2)}, ${f(c.etaDiffuser, 2)}`],
  ];
  return buildMedDocument(adjustedMed(r), name, date, {
    title: 'MED-TVC design report', warnings: r.warnings, results,
    inputs: [['Motive steam pressure', `${f(c.motiveP, 0)} kPa`], ['Ejector efficiencies', `${f(c.etaNozzle, 2)} / ${f(c.etaMixing, 2)} / ${f(c.etaDiffuser, 2)}`]],
    blocks: [h('Thermocompressor'), kv(ejector),
      { text: `Final condenser after the ejector: ${f(r.condenser.vapor, 2)} kg/s of vapor, ${f(r.condenser.duty, 0)} kW, ${f(r.condenser.area, 0)} m².`, color: MUTED, margin: [0, 6, 0, 0] }],
    basis: 'Thermocompressor: one-dimensional ejector with constant-pressure mixing and efficiencies for nozzle, mixing and diffuser; steam properties from IAPWS-IF97. The ejector entrains vapor from the last effect and its discharge is the heating steam of effect 1. ',
  }, scaling);
}

export const exportTvcPdf = (r: TvcResult, name: string, scaling?: ScaleReport | null) => downloadPdf(buildTvcDocument(r, name, new Date(), scaling), 'MED-TVC_Report', name);
