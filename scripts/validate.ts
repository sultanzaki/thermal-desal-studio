// Runs every benchmark in tests/fixtures/benchmarks.json and prints deviations. Exit code 1 if any fails.
// Usage: node --experimental-strip-types scripts/validate.ts [path/to/benchmarks.json]
import { readFileSync } from 'node:fs';
import { DEFAULT_CONFIG } from '../src/studio/model.ts';
import { runBenchmark, type Benchmark } from '../src/studio/validation.ts';

const file = process.argv[2] ?? new URL('../tests/fixtures/benchmarks.json', import.meta.url).pathname;
const list = JSON.parse(readFileSync(file, 'utf8')) as Benchmark[];
const defaults = { med: DEFAULT_CONFIG.med, msf: DEFAULT_CONFIG.msf, mvc: DEFAULT_CONFIG.mvc, tvc: DEFAULT_CONFIG.tvc };
let failed = 0;
if (!list.length) console.log('No benchmarks yet. See docs/VALIDATION.md for the format.');
for (const b of list) {
  const r = runBenchmark(b, defaults);
  if (!r.pass) failed++;
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id}  (${r.process.toUpperCase()}, ${r.source})`);
  if (r.error) console.log(`      ${r.error}`);
  for (const c of r.checks) console.log(`      ${c.pass ? 'ok  ' : 'FAIL'} ${c.metric.padEnd(16)} reference ${c.reference}  model ${c.model.toPrecision(5)}  deviation ${(c.deviation * 100).toFixed(1)} % (allowed ${(c.tolerance * 100).toFixed(0)} %)`);
}
process.exit(failed ? 1 : 0);
