'use client';
import { useMemo } from 'react';
import type { MedInput } from './med/model.ts';
import type { MsfInput } from './msf/model.ts';
import type { MvcInput } from './mvc/model.ts';
import type { TvcInput } from './tvc/model.ts';
import type { StudioConfig } from './model.ts';
import type { CompareInput } from './compare.ts';
import { CAPACITIES, sweepCapacity, sweepMed, sweepMsf, sweepMvc, sweepTvc, type SweepPoint } from './sweep.ts';
import { PROCESSES, PROCESS_KINDS } from './model.ts';
import { SweepCard, type Series } from './ui.tsx';

const col = (pts: SweepPoint[], k: string) => pts.map(p => p.v[k]);
const one = (name: string, pts: SweepPoint[], k: string, unit: string, d = 2, cls = 'l-p0'): Series => ({ name, cls, values: col(pts, k), unit, digits: d });
const idx = (pts: SweepPoint[], x: number) => pts.findIndex(p => p.x === x);

export function MedSweep({ c }: { c: MedInput }) {
  const pts = useMemo(() => sweepMed(c), [c]);
  return <SweepCard title="Scaling with number of effects" xLabel="Effects" labels={pts.map(p => p.x)} mark={idx(pts, c.effects)}
    note="Each point re-solves the whole plant with all other inputs unchanged. More effects raise GOR with diminishing returns while heat transfer area keeps growing; points the model cannot solve are omitted."
    charts={[{ title: 'Gain output ratio', unit: '', series: [one('GOR', pts, 'gor', '')] },
      { title: 'Specific heat transfer area', unit: 'm²/(m³/day)', series: [one('Area', pts, 'area', 'm²/(m³/day)', 2, 'l-p1')] }]} />;
}
export function MsfSweep({ c }: { c: MsfInput }) {
  const pts = useMemo(() => sweepMsf(c), [c]);
  return <SweepCard title="Scaling with number of stages" xLabel="Stages" labels={pts.map(p => p.x)} mark={idx(pts, c.stages)}
    note="Stages are varied with the same share of heat recovery stages. More stages recover more heat per kg of brine but add area."
    charts={[{ title: 'Gain output ratio', unit: '', series: [one('GOR', pts, 'gor', '')] },
      { title: 'Specific heat transfer area', unit: 'm²/(m³/day)', series: [one('Area', pts, 'area', 'm²/(m³/day)', 2, 'l-p1')] }]} />;
}
export function MvcSweep({ c }: { c: MvcInput }) {
  const pts = useMemo(() => sweepMvc(c), [c]);
  return <SweepCard title="Trade-off with temperature lift" xLabel="Lift (K)" labels={pts.map(p => p.x)} mark={idx(pts, c.lift)}
    note="A larger lift across the evaporator needs less area but more compressor work: this is the main design trade-off of an MVC plant."
    charts={[{ title: 'Specific electric energy', unit: 'kWh/m³', series: [one('Energy', pts, 'energy', 'kWh/m³', 1)] },
      { title: 'Specific heat transfer area', unit: 'm²/(m³/day)', series: [one('Area', pts, 'area', 'm²/(m³/day)', 2, 'l-p1')] }]} />;
}
export function TvcSweep({ c }: { c: TvcInput }) {
  const pts = useMemo(() => sweepTvc(c), [c]);
  return <SweepCard title="Trade-off with motive steam pressure" xLabel="Motive (kPa)" labels={pts.map(p => p.x)} mark={idx(pts, c.motiveP)}
    note="Higher motive pressure entrains more vapor per kg of motive steam up to the point where the compression ratio is no longer reached."
    charts={[{ title: 'Gain output ratio', unit: '', series: [one('GOR', pts, 'gor', '')] },
      { title: 'Entrainment ratio', unit: 'kg/kg', series: [one('Ra', pts, 'ratio', 'kg/kg', 2, 'l-p1')] }]} />;
}
export function CapacitySweep({ cfg, c }: { cfg: StudioConfig; c: CompareInput }) {
  const pts = useMemo(() => sweepCapacity(cfg, c), [cfg, c]);
  const series = (k: string, unit: string, d: number): Series[] => PROCESS_KINDS.map((p, i) => ({ name: PROCESSES[p].label, cls: `l-p${i}`, values: col(pts, `${p}-${k}`), unit, digits: d }));
  return <SweepCard title="Size and running cost versus capacity" xLabel="m³/day" labels={pts.map(p => p.x.toLocaleString('en-US'))} xs={pts.map(p => p.x)} mark={idx(pts, c.capacity)}
    note={`Totals at ${CAPACITIES.map(x => x.toLocaleString('en-US')).join(', ')} m³/day. The models scale linearly with capacity (no limit on unit size, no economy of scale), so these lines show proportional growth only; capital cost and unit-size limits are not modelled. Energy cost uses the prices entered and excludes pumping unless allowed for.`}
    charts={[{ title: 'Heat transfer area', unit: 'm²', series: series('area', 'm²', 0), digits: 0 }, { title: 'Energy cost per day', unit: 'USD/day', series: series('cost', 'USD/day', 0), digits: 0 }]} />;
}
