/** Design sweeps: re-run a model while one design variable changes, to show how the result scales. */
import { solveMed, type MedInput } from './med/model.ts';
import { solveMsf, type MsfInput } from './msf/model.ts';
import { solveMvc, type MvcInput } from './mvc/model.ts';
import { solveTvc, type TvcInput } from './tvc/model.ts';
import { compareProcesses } from './compare.ts';
import type { StudioConfig } from './model.ts';
import type { CompareInput } from './compare.ts';

export interface SweepPoint { x: number; v: Record<string, number> }

/** Points the model rejects (an infeasible design at that value) are left out rather than faked. */
function run(xs: number[], f: (x: number) => Record<string, number>): SweepPoint[] {
  const out: SweepPoint[] = [];
  for (const x of xs) { try { const v = f(x); if (Object.values(v).every(Number.isFinite)) out.push({ x, v }); } catch { /* infeasible here */ } }
  return out;
}
const range = (a: number, b: number, s = 1) => { const r: number[] = []; for (let x = a; x <= b + 1e-9; x += s) r.push(Number(x.toFixed(6))); return r; };

export const sweepMed = (c: MedInput) => run(range(3, 16), n => { const r = solveMed({ ...c, effects: n }); return { gor: r.gor, area: r.specificArea, energy: r.specificEnergy }; });
export const sweepMsf = (c: MsfInput) => run(range(10, 40, 2), n => {
  const rec = Math.min(n - 1, Math.max(1, Math.round((n * c.recoveryStages) / c.stages)));
  const r = solveMsf({ ...c, stages: n, recoveryStages: rec }); return { gor: r.gor, area: r.specificArea, energy: r.specificEnergy };
});
export const sweepMvc = (c: MvcInput) => run(range(3, 12), l => { const r = solveMvc({ ...c, lift: l }); return { energy: r.specificEnergy, area: r.specificArea }; });
export const sweepTvc = (c: TvcInput) => run(range(300, 1800, 100), p => { const r = solveTvc({ ...c, motiveP: p }); return { gor: r.gor, ratio: r.entrained / r.motive, energy: r.specificEnergy }; });
export const CAPACITIES = [1000, 2000, 5000, 10000, 20000, 50000];
export const sweepCapacity = (cfg: StudioConfig, c: CompareInput) => run(CAPACITIES, cap => {
  const v: Record<string, number> = {};
  for (const r of compareProcesses(cfg, { ...c, capacity: cap })) { if (!r.ok) return { bad: NaN }; v[`${r.process}-area`] = r.specificArea * cap; v[`${r.process}-cost`] = r.energyCost * cap; }
  return v;
});
