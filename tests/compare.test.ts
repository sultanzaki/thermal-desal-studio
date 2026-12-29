import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_COMPARE, compareProcesses, validateCompare } from '../src/studio/compare.ts';
import { buildCompareDocument } from '../src/studio/compare-report.ts';
import { BLANK_CONFIG, DEFAULT_CONFIG, normalizeConfig, validateConfig } from '../src/studio/model.ts';
import { solveMed } from '../src/studio/med/model.ts';
import { solveMvc } from '../src/studio/mvc/model.ts';

const rows = (o = {}) => compareProcesses(DEFAULT_CONFIG, { ...DEFAULT_COMPARE, ...o });

test('compare: all four processes calculate at the common capacity and match their own models', () => {
  const r = rows({ capacity: 8000 });
  assert.deepEqual(r.map(x => x.process), ['med', 'msf', 'mvc', 'tvc']);
  assert.ok(r.every(x => x.ok));
  const med = solveMed({ ...DEFAULT_CONFIG.med, capacity: 8000 });
  assert.equal(r[0].thermal, med.specificEnergy);
  const mvc = solveMvc({ ...DEFAULT_CONFIG.mvc, capacity: 8000 });
  assert.equal(r[2].electric, mvc.specificEnergy); assert.equal(r[2].thermal, 0); assert.equal(r[2].gor, null);
});
test('compare: ordering of the default designs', () => {
  const r = rows();
  const g = (p: string) => r.find(x => x.process === p)!.gor!;
  assert.ok(g('tvc') > g('med'), 'the ejector improves GOR');
  assert.ok(r.find(x => x.process === 'tvc')!.thermal < r.find(x => x.process === 'med')!.thermal);
});
test('compare: energy cost follows the prices and the auxiliary allowance', () => {
  const a = rows(), b = rows({ heatPrice: 40 }), c = rows({ elecPrice: 160 }), d = rows({ auxElec: 2 });
  const get = (x: typeof a, p: string) => x.find(y => y.process === p)!;
  assert.ok(Math.abs(get(a, 'med').energyCost - get(a, 'med').thermal * 0.02) < 1e-12);
  assert.ok(Math.abs(get(b, 'med').energyCost - 2 * get(a, 'med').energyCost) < 1e-12);
  assert.equal(get(b, 'mvc').energyCost, get(a, 'mvc').energyCost);
  assert.ok(Math.abs(get(c, 'mvc').energyCost - 2 * get(a, 'mvc').energyCost) < 1e-12);
  assert.ok(Math.abs(get(d, 'med').energyCost - get(a, 'med').energyCost - 2 * 0.08) < 1e-12);
  assert.ok(Math.abs(get(d, 'mvc').electric - get(a, 'mvc').electric - 2) < 1e-12);
});
test('compare: a process that cannot be calculated reports why and does not stop the others', () => {
  const cfg = normalizeConfig({ msf: { ...DEFAULT_CONFIG.msf, recoveryStages: 19 } });
  const r = compareProcesses(cfg, DEFAULT_COMPARE);
  const msf = r.find(x => x.process === 'msf')!;
  assert.equal(msf.ok, false); assert.match(msf.error!, /driving force/);
  assert.ok(r.filter(x => x.ok).length === 3);
});
test('compare: settings are validated and persisted with the project document', () => {
  assert.throws(() => validateCompare({ ...DEFAULT_COMPARE, capacity: 0 }));
  assert.throws(() => validateCompare({ ...DEFAULT_COMPARE, heatPrice: NaN }));
  assert.throws(() => validateConfig({ ...DEFAULT_CONFIG, compare: { ...DEFAULT_COMPARE, elecPrice: -1 } }));
  assert.doesNotThrow(() => validateConfig(DEFAULT_CONFIG));
  assert.doesNotThrow(() => validateConfig(BLANK_CONFIG));                          // an unfinished design can be saved
  assert.throws(() => validateConfig({ ...BLANK_CONFIG, med: { ...BLANK_CONFIG.med, capacity: -1 } }));
  assert.deepEqual(normalizeConfig({ name: 'x' }).compare, DEFAULT_COMPARE);
});
test('compare report: lists every process and the caveat', () => {
  const text = JSON.stringify(buildCompareDocument(rows(), DEFAULT_COMPARE, 'Case', new Date('2026-01-02T00:00:00Z')));
  for (const p of ['MED', 'MSF', 'MVC', 'TVC']) assert.ok(text.includes(p));
  assert.ok(text.includes('not a total water cost') && text.includes('2026-01-02'));
});

test('blank inputs are detected, and the example is not blank', async () => {
  const { isBlank, BLANK_MED, BLANK_MSF, BLANK_MVC, BLANK_TVC } = await import('../src/studio/blank.ts');
  const { DEFAULT_MED } = await import('../src/studio/med/model.ts');
  const { DEFAULT_MSF } = await import('../src/studio/msf/model.ts');
  const { DEFAULT_MVC } = await import('../src/studio/mvc/model.ts');
  const { DEFAULT_TVC } = await import('../src/studio/tvc/model.ts');
  assert.ok(isBlank(BLANK_MED, DEFAULT_MED) && isBlank(BLANK_MSF, DEFAULT_MSF) && isBlank(BLANK_MVC, DEFAULT_MVC) && isBlank(BLANK_TVC, DEFAULT_TVC));
  assert.ok(!isBlank(DEFAULT_MED, DEFAULT_MED) && !isBlank({ ...BLANK_MED, capacity: 100 }, DEFAULT_MED));
  assert.equal(BLANK_MSF.nea, true); assert.equal(BLANK_MED.feedMode, 'parallel'); assert.equal(BLANK_MED.capacity, 0);
});
