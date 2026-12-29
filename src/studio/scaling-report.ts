import { MINERALS, caSO4Verdict, type ScaleFeed, type ScaleRow } from './scaling.ts';
import { LAYOUT, MUTED, WARN, f, h, td, th } from './report-kit.ts';

export interface ScaleReport { rows: ScaleRow[]; feed: ScaleFeed; /** column heading, "Effect" or "Stage" */ xLabel: string }

/** The scale formation section of a report; empty when the check was not run for the current design. */
export function scalingBlocks(s?: ScaleReport | null): unknown[] {
  if (!s || !s.rows.length) return [];
  const v = caSO4Verdict(s.rows);
  const verdict = v.status === 'ok' ? 'Calcium sulfate stays undersaturated.' : v.status === 'watch' ? 'Calcium sulfate comes close to saturation (within 0.3 of SI = 0).' : 'Calcium sulfate is supersaturated.';
  const body = s.rows.map(r => [td(r.label, 'left'), td(f(r.tempC)), td(f(r.salinity * 1000)), td(f(r.ionicStrength, 2)), td(f(r.pH, 2)), ...MINERALS.map(m => td(f(r.si[m], 2)))]);
  return [
    h('Scale formation (PHREEQC)'),
    { text: `${verdict} Highest SI ${f(v.si, 2)} (${v.phase.toLowerCase()}) at ${v.row.label}, ${f(v.row.tempC, 0)} °C and ${f(v.row.salinity * 1000, 1)} g/kg.`, color: v.status === 'ok' ? undefined : WARN, margin: [0, 0, 0, 6] },
    { table: { headerRows: 1, widths: ['auto', ...Array(8).fill('*')], body: [[th(s.xLabel, 'left'), th('Brine °C'), th('g/kg'), th('I mol/kg'), th('pH'), ...MINERALS.map(m => th(`SI ${m.toLowerCase()}`))], ...body] }, layout: LAYOUT, fontSize: 8 },
    { text: `Standard seawater composition concentrated to each salinity; carbonate system closed at 25 °C (feed pH ${f(s.feed.pH, 1)}, alkalinity ${f(s.feed.alkalinity, 1)} meq/kg) and then heated; PHREEQC with phreeqc.dat. SI < 0 undersaturated, SI > 0 supersaturated. Calcium sulfate sets the verdict; calcite and aragonite are supersaturated in seawater at 25 °C and are shown for information. Thermodynamic screen only: kinetics, antiscalant, tube-wall temperature, CO₂ release, calcium sulfate hemihydrate, magnesium hydroxide and silica are not modelled, and the composition is not your water analysis. Above I = 1 mol/kg the activity model is at the edge of its range.`, color: MUTED, fontSize: 8, margin: [0, 6, 0, 0] },
  ];
}
