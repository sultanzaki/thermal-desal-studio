/** Validation harness: compares model results with reference data (plant measurements, manufacturer projections or published
 *  worked examples) against pass criteria that are written down with each benchmark before the comparison is run. */
import { solveMed } from './med/model.ts';
import { solveMsf } from './msf/model.ts';
import { solveMvc } from './mvc/model.ts';
import { solveTvc } from './tvc/model.ts';
import type { ProcessKind } from './model.ts';

/** Outputs a benchmark can constrain. Values are model results in the units of the process pages. */
export const METRICS = ['gor', 'steam', 'specificEnergy', 'electricPower', 'totalArea', 'specificArea', 'feed', 'cooling', 'recycle', 'entrainmentRatio', 'motive'] as const;
export type Metric = (typeof METRICS)[number];

export interface Expectation {
  metric: Metric;
  /** Reference value from the source. */
  value: number;
  /** Largest acceptable relative deviation, fixed before the comparison, e.g. 0.1 for 10 %. */
  tolerance: number;
  note?: string;
}
export interface Benchmark {
  id: string;
  process: ProcessKind;
  /** Where the reference numbers come from: document, plant, date. Required. */
  source: string;
  kind: 'plant' | 'manufacturer' | 'literature';
  /** Inputs of the process model, merged over its defaults. */
  inputs: Record<string, unknown>;
  expect: Expectation[];
}
export interface CheckResult { metric: Metric; reference: number; model: number; deviation: number; tolerance: number; pass: boolean }
export interface BenchmarkResult { id: string; process: ProcessKind; source: string; checks: CheckResult[]; pass: boolean; error?: string }

export function validateBenchmark(b: Benchmark): void {
  const bad = (m: string) => { throw new Error(`Benchmark ${b.id ?? '?'}: ${m}`); };
  if (!b.id || !b.source || !b.source.trim()) bad('id and source are required.');
  if (!['med', 'msf', 'mvc', 'tvc'].includes(b.process)) bad('unknown process.');
  if (!['plant', 'manufacturer', 'literature'].includes(b.kind)) bad('unknown kind.');
  if (!Array.isArray(b.expect) || b.expect.length === 0) bad('at least one expectation is required.');
  for (const e of b.expect) {
    if (!METRICS.includes(e.metric)) bad(`unknown metric ${e.metric}.`);
    if (!Number.isFinite(e.value) || e.value === 0) bad(`reference value for ${e.metric} must be a non-zero number.`);
    if (!(e.tolerance > 0 && e.tolerance <= 1)) bad(`tolerance for ${e.metric} must be between 0 and 1 and stated in advance.`);
  }
}

function modelMetrics(p: ProcessKind, defaults: Record<ProcessKind, object>, inputs: Record<string, unknown>): Partial<Record<Metric, number>> {
  const x = { ...defaults[p], ...inputs } as never;
  if (p === 'med') { const r = solveMed(x); return { gor: r.gor, steam: r.steam, specificEnergy: r.specificEnergy, totalArea: r.totalArea, specificArea: r.specificArea, feed: r.feed, cooling: r.cooling }; }
  if (p === 'msf') { const r = solveMsf(x); return { gor: r.gor, steam: r.steam, specificEnergy: r.specificEnergy, totalArea: r.totalArea, specificArea: r.specificArea, feed: r.feed, cooling: r.cooling, recycle: r.recycle }; }
  if (p === 'mvc') { const r = solveMvc(x); return { specificEnergy: r.specificEnergy, electricPower: r.electricPower, totalArea: r.totalArea, specificArea: r.specificArea, feed: r.feed }; }
  const r = solveTvc(x);
  return { gor: r.gor, steam: r.motive, motive: r.motive, specificEnergy: r.specificEnergy, totalArea: r.totalArea, specificArea: r.specificArea, feed: r.med.feed, cooling: r.condenser.cooling, entrainmentRatio: r.ejector.entrainmentRatio };
}

export function runBenchmark(b: Benchmark, defaults: Record<ProcessKind, object>): BenchmarkResult {
  validateBenchmark(b);
  try {
    const m = modelMetrics(b.process, defaults, b.inputs);
    const checks = b.expect.map(e => {
      const model = m[e.metric];
      if (model === undefined) throw new Error(`The ${b.process.toUpperCase()} model has no result "${e.metric}".`);
      const deviation = (model - e.value) / e.value;
      return { metric: e.metric, reference: e.value, model, deviation, tolerance: e.tolerance, pass: Math.abs(deviation) <= e.tolerance };
    });
    return { id: b.id, process: b.process, source: b.source, checks, pass: checks.every(c => c.pass) };
  } catch (e) {
    return { id: b.id, process: b.process, source: b.source, checks: [], pass: false, error: (e as Error).message };
  }
}
