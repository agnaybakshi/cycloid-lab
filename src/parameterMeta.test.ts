import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, type Params } from './model';
import { createDesignJson, parseDesignJson } from './export';
import { PARAMETER_META, toDisplayValue, fromDisplayValue } from './parameterMeta';
import { RESULT_HELP } from './helpContent';

test('diameter entry preserves the existing radius-valued model and saved design schema', () => {
  const p: Params = { ...DEFAULT_PARAMS, N: 36, R: 34, rollerRadius: 2.5, e: .75,
    outputPitchRadius: 22, outputPinRadius: 2.5, boreRadius: 10.5 };
  const displayed: Partial<Params> = { R: 68, rollerRadius: 5, boreRadius: 21, outputPitchRadius: 44, outputPinRadius: 5 };
  for (const [name, display] of Object.entries(displayed)) {
    const key = name as keyof Params;
    assert.equal(toDisplayValue(key, p[key]), display);
    assert.equal(fromDisplayValue(key, display), p[key]);
  }
  const edited = { ...p, R: fromDisplayValue('R', 70), rollerRadius: fromDisplayValue('rollerRadius', 5) };
  const saved = parseDesignJson(createDesignJson(edited));
  assert.equal(saved.R, 35);
  assert.equal(saved.rollerRadius, 2.5);
  assert.equal(toDisplayValue('R', saved.R), 70);
  assert.equal(toDisplayValue('rollerRadius', saved.rollerRadius), 5);
});

test('one-sided offsets, thickness and gaps are not doubled by the diameter presentation', () => {
  for (const key of ['e', 'profileClearance', 'outputClearance', 'discThickness', 'discGap'] as const) {
    assert.equal(toDisplayValue(key, .1), .1, key);
    assert.equal(fromDisplayValue(key, .1), .1, key);
  }
  const r = fromDisplayValue('outputPinRadius', 5);
  const e = fromDisplayValue('e', .76);
  const c = fromDisplayValue('outputClearance', .1);
  assert.ok(Math.abs(2 * (r + e + c) - 6.72) < 1e-12);
  assert.equal(toDisplayValue('bearingRadius', 8), 16);
  assert.match(PARAMETER_META.bearingRadius.help.caution!, /not automatically/);
});

test('every parameter has a specific explanation and preserves its value through presentation', () => {
  assert.deepEqual(Object.keys(PARAMETER_META).sort(), Object.keys(DEFAULT_PARAMS).sort());
  for (const key of Object.keys(DEFAULT_PARAMS) as (keyof Params)[]) {
    const m = PARAMETER_META[key];
    assert.ok(m.label.length > 0 && m.step > 0);
    assert.ok(m.help.meaning.length > 30 && m.help.increase && m.help.decrease && m.help.caution, key);
    assert.equal(fromDisplayValue(key, toDisplayValue(key, DEFAULT_PARAMS[key])), DEFAULT_PARAMS[key], key);
  }
  assert.equal(PARAMETER_META.churningCoeff.unit, 'W/(rad/s)³');
  for (const title of ['Ring and output loads through one input turn', 'Minimum convex profile radius',
    'Profile regularity margin', 'Ring vs. output force', 'Cycle resolution', 'Input shaft angle',
    'Playback speed', 'Profile export tolerance', 'Study variable', 'Sweep start', 'Sweep end', 'Disc to export']) {
    assert.ok(RESULT_HELP[title]?.meaning.length > 20, title);
  }
});
