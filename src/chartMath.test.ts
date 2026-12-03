import test from 'node:test';
import assert from 'node:assert/strict';
import { axisLabelLines, axisTicks, chartValue, closestSample, coordinateDomain, linePath, valueDomain } from './chartMath';

test('physical angle and efficiency limits are retained exactly without padding', () => {
  assert.deepEqual(valueDomain([33.6, 90], [0, 90]), [0, 90]);
  assert.deepEqual(valueDomain([0, 86.6], [0, 100]), [0, 100]);
  assert.deepEqual(axisTicks([0, 90], { requested: [0, 30, 60, 90] }), [0, 30, 60, 90]);
});
test('force domains include zero, signed curvature retains negative data, all-zero values remain defined', () => {
  assert.deepEqual(valueDomain([433, 500.000000000001]), [0, 500]);
  const signed = valueDomain([-0.3927, 3.8907]);
  assert.ok(signed[0] <= -0.3927 && signed[1] >= 3.8907);
  assert.ok(axisTicks(signed).includes(0));
  assert.deepEqual(valueDomain([0, 0, null, NaN, Infinity]), [0, 1]);
});
test('pin-index ticks are integers and endpoint bars receive visible space', () => {
  for (const count of [6, 8, 36, 120]) {
    const x = Array.from({ length: count }, (_, i) => i + 1), domain = coordinateDomain(x, true), ticks = axisTicks(domain, { integer: true });
    assert.ok(ticks.every(v => Number.isInteger(v) && v >= 1 && v <= count));
    assert.equal(ticks[0], 1); assert.equal(ticks.at(-1), count);
    assert.ok(domain[0] < 1 && domain[1] > count);
  }
});
test('null, nonfinite and missing samples never connect a line through a gap', () => {
  assert.equal(linePath([0, 1, 2, 3, 4, 5, 6], [1, 2, null, 4, NaN, 6], x => x, y => y), 'M0.00,1.00 L1.00,2.00 M3.00,4.00 M5.00,6.00');
  assert.equal(linePath([0, NaN, 2], [1, 2, 3], x => x, y => y), 'M0.00,1.00 M2.00,3.00');
});
test('sample inspection ignores invalid coordinates and preserves useful numeric precision', () => {
  assert.equal(closestSample([NaN, 1, 2, 3], 2.1), 2); assert.equal(closestSample([NaN], 1), null);
  assert.equal(chartValue(90), '90'); assert.equal(chartValue(0.795916), '0.7959'); assert.equal(chartValue(NaN), 'N/A');
});
test('narrow-plot axis labels wrap without losing words or units', () => {
  const label = 'Input speed magnitude (rpm)';
  assert.equal(axisLabelLines(label, 22).length, 2);
  assert.equal(axisLabelLines(label, 22).join(' '), label);
  assert.deepEqual(axisLabelLines('Ring pin number', 22), ['Ring pin number']);
  assert.deepEqual(axisTicks([.4, 6.6], { integer: true, target: 3 }), [1, 2, 3, 4, 5, 6]);
});
