import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_CONFIG } from '../src/studio/model.ts';
import { runBenchmark, validateBenchmark, type Benchmark } from '../src/studio/validation.ts';
import { solveMed } from '../src/studio/med/model.ts';

const defaults = { med: DEFAULT_CONFIG.med, msf: DEFAULT_CONFIG.msf, mvc: DEFAULT_CONFIG.mvc, tvc: DEFAULT_CONFIG.tvc };
const synthetic = (over: Partial<Benchmark> = {}): Benchmark => ({
  id: 'synthetic-med', process: 'med', kind: 'literature', source: 'self-consistency check, not a real reference',
  inputs: { capacity: 3000, effects: 5 }, expect: [{ metric: 'gor', value: solveMed({ ...DEFAULT_CONFIG.med, capacity: 3000, effects: 5 }).gor, tolerance: 0.01 }], ...over,
});

test('validation: the committed benchmark file is well formed and every benchmark in it passes', () => {
  const list = JSON.parse(readFileSync(new URL('./fixtures/benchmarks.json', import.meta.url), 'utf8')) as Benchmark[];
  assert.ok(Array.isArray(list));
  for (const b of list) { const r = runBenchmark(b, defaults); assert.ok(r.pass, `${b.id}: ${JSON.stringify(r.checks)} ${r.error ?? ''}`); }
});
test('validation: runner reports deviation and pass or fail against the stated tolerance', () => {
  const ok = runBenchmark(synthetic(), defaults);
  assert.ok(ok.pass && Math.abs(ok.checks[0].deviation) < 1e-12);
  const b = synthetic(); b.expect[0].value *= 1.2;
  const bad = runBenchmark(b, defaults);
  assert.equal(bad.pass, false); assert.ok(bad.checks[0].deviation < -0.15 && bad.checks[0].deviation > -0.17);
  const wide = synthetic(); wide.expect[0].value *= 1.2; wide.expect[0].tolerance = 0.2;
  assert.ok(runBenchmark(wide, defaults).pass);
});
test('validation: every process and its metrics can be checked', () => {
  for (const [process, metric] of [['msf', 'recycle'], ['mvc', 'electricPower'], ['tvc', 'entrainmentRatio'], ['tvc', 'motive'], ['med', 'cooling']] as const) {
    const r = runBenchmark({ id: `${process}-${metric}`, process, kind: 'literature', source: 'x', inputs: {}, expect: [{ metric, value: 1, tolerance: 1 }] }, defaults);
    assert.ok(!r.error && r.checks.length === 1, `${process} ${metric}: ${r.error}`);
  }
});
test('validation: a benchmark without a source or a stated tolerance is rejected', () => {
  assert.throws(() => validateBenchmark(synthetic({ source: ' ' })));
  const b = synthetic(); b.expect[0].tolerance = 0; assert.throws(() => validateBenchmark(b));
  const c = synthetic(); c.expect[0].value = 0; assert.throws(() => validateBenchmark(c));
  assert.throws(() => validateBenchmark(synthetic({ expect: [] })));
});
test('validation: a model that cannot calculate the benchmark fails it with the reason', () => {
  const r = runBenchmark(synthetic({ inputs: { effects: 24, tbt: 60, steamT: 63, lastVaporT: 45 } }), defaults);
  assert.equal(r.pass, false); assert.match(r.error!, /driving force|range/);
});
