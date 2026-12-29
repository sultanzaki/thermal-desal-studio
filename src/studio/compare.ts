/** Side-by-side comparison of the four processes at one capacity, using each process's own saved inputs.
 *  Only the capacity is overridden, so the comparison reflects the designs the user actually made. Energy cost covers
 *  heat and compressor electricity only: no capital cost, pumps (unless `auxElec` is given), chemicals or labour. */
import { solveMed, type MedResult } from './med/model.ts';
import { solveMsf, type MsfResult } from './msf/model.ts';
import { solveMvc, type MvcResult } from './mvc/model.ts';
import { solveTvc, type TvcResult } from './tvc/model.ts';
import type { ProcessKind, StudioConfig } from './model.ts';

export interface CompareInput {
  capacity: number;
  /** Price of heat (steam), USD per MWh thermal. */
  heatPrice: number;
  /** Price of electricity, USD per MWh. */
  elecPrice: number;
  /** Pumping and auxiliary electricity added to the thermal processes, kWh/m³ (the models do not compute pumps). */
  auxElec: number;
}
export const DEFAULT_COMPARE: CompareInput = { capacity: 5000, heatPrice: 20, elecPrice: 80, auxElec: 0 };

export interface CompareRow {
  process: ProcessKind;
  ok: boolean;
  error?: string;
  /** Heat from steam, kWh thermal per m³ (0 for MVC). */
  thermal: number;
  /** Electricity, kWh per m³ (compressor for MVC, auxiliary otherwise). */
  electric: number;
  /** Kg of distillate per kg of (motive) steam; null for MVC. */
  gor: number | null;
  specificArea: number;
  energyCost: number;
  warnings: number;
  detail: MedResult | MsfResult | MvcResult | TvcResult | null;
}

const FAIL = (process: ProcessKind, error: string): CompareRow => ({ process, ok: false, error, thermal: NaN, electric: NaN, gor: null, specificArea: NaN, energyCost: NaN, warnings: 0, detail: null });

export function compareProcesses(cfg: StudioConfig, c: CompareInput): CompareRow[] {
  const cost = (th: number, el: number) => (th * c.heatPrice + el * c.elecPrice) / 1000;
  const run = (p: ProcessKind): CompareRow => {
    try {
      if (p === 'med') { const r = solveMed({ ...cfg.med, capacity: c.capacity }); return { process: p, ok: true, thermal: r.specificEnergy, electric: c.auxElec, gor: r.gor, specificArea: r.specificArea, energyCost: cost(r.specificEnergy, c.auxElec), warnings: r.warnings.length, detail: r }; }
      if (p === 'msf') { const r = solveMsf({ ...cfg.msf, capacity: c.capacity }); return { process: p, ok: true, thermal: r.specificEnergy, electric: c.auxElec, gor: r.gor, specificArea: r.specificArea, energyCost: cost(r.specificEnergy, c.auxElec), warnings: r.warnings.length, detail: r }; }
      if (p === 'tvc') { const r = solveTvc({ ...cfg.tvc, capacity: c.capacity }); return { process: p, ok: true, thermal: r.specificEnergy, electric: c.auxElec, gor: r.gor, specificArea: r.specificArea, energyCost: cost(r.specificEnergy, c.auxElec), warnings: r.warnings.length, detail: r }; }
      const r = solveMvc({ ...cfg.mvc, capacity: c.capacity });
      return { process: p, ok: true, thermal: 0, electric: r.specificEnergy + c.auxElec, gor: null, specificArea: r.specificArea, energyCost: cost(0, r.specificEnergy + c.auxElec), warnings: r.warnings.length, detail: r };
    } catch (e) { if (e instanceof Error) return FAIL(p, e.message); throw e; }
  };
  return (['med', 'msf', 'mvc', 'tvc'] as ProcessKind[]).map(run);
}

export function validateCompare(c: CompareInput): void {
  const f = (v: number, lo: number, hi: number, l: string) => { if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${l} must be between ${lo} and ${hi}.`); };
  f(c.capacity, 1, 1e6, 'Capacity'); f(c.heatPrice, 0, 1000, 'Heat price'); f(c.elecPrice, 0, 2000, 'Electricity price'); f(c.auxElec, 0, 20, 'Auxiliary electricity');
}
