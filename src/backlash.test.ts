import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, TAU, analyze, evaluate, profileGeometry, rotate, type Params, type Snapshot } from './model';

const DEG = 180 / Math.PI;
const close = (actual: number, expected: number, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected} (tolerance ${tolerance})`);
const numeric = (value: number | null) => { assert.notEqual(value, null); assert.ok(Number.isFinite(value)); return value!; };
const cross = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x * b.y - a.y * b.x;

function outputVector(p: Params, theta: number, pin: number) {
  const angle = -theta / (p.N - 1) + TAU * pin / p.outputCount;
  return { x: p.outputPitchRadius * Math.cos(angle), y: p.outputPitchRadius * Math.sin(angle) };
}

/** Independent feasibility of every linear gap, eliminating each disc rotation. */
function feasible(p: Params, state: Snapshot, carrierAngle: number) {
  return state.discs.every(disc => {
    let lower = -Infinity, upper = Infinity;
    const constrain = (coefficient: number, rhs: number) => {
      if (coefficient > 1e-12) upper = Math.min(upper, rhs / coefficient);
      else if (coefficient < -1e-12) lower = Math.max(lower, rhs / coefficient);
      else assert.ok(rhs >= -1e-12);
    };
    for (const contact of disc.ringContacts) {
      const q = { x: contact.point.x - disc.center.x, y: contact.point.y - disc.center.y };
      constrain(cross(q, contact.normal), p.profileClearance);
    }
    for (const contact of disc.outputContacts) {
      const b = cross(outputVector(p, state.theta, contact.pin), contact.normal);
      constrain(-b, p.outputClearance - b * carrierAngle);
    }
    return lower <= upper + 2e-13;
  });
}

test('zero specified clearances produce zero ideal geometric backlash at every checked phase', () => {
  for (const outputCount of [3, 5, 6]) for (const theta of [0, .137, 1.123, TAU, 17.81]) {
    const b = evaluate({ ...DEFAULT_PARAMS, outputCount }, theta).backlash;
    for (const value of [b.outputDegrees, b.ringOnlyDegrees, b.outputOnlyDegrees, b.lowerDegrees, b.upperDegrees]) close(numeric(value), 0);
  }
});

test('backlash gap derivatives have the signed geometry of fixed ring rollers and circular output holes', () => {
  const p = { ...DEFAULT_PARAMS, N: 12, outputCount: 5, e: 1.5, profileClearance: .003, outputClearance: .006 };
  const theta = .731, h = 1e-6, state = evaluate(p, theta);
  for (const disc of state.discs) {
    for (const contact of disc.ringContacts) {
      const beta = TAU * contact.pin / p.N;
      const pg = profileGeometry(p, beta - disc.rotation), q = rotate(pg.point, disc.rotation);
      const roller = { x: p.R * Math.cos(beta), y: p.R * Math.sin(beta) };
      const gap = (angle: number) => {
        const point = rotate(q, angle);
        return Math.hypot(roller.x - disc.center.x - point.x, roller.y - disc.center.y - point.y) - p.rollerRadius;
      };
      close(gap(0), p.profileClearance, 2e-13);
      close((gap(h) - gap(-h)) / (2 * h), -cross(q, contact.normal), 2e-7);
    }
    for (const contact of disc.outputContacts) {
      const a = outputVector(p, theta, contact.pin);
      const gap = (carrierAngle: number) => {
        const pin = rotate(a, carrierAngle);
        const distance = Math.hypot(disc.center.x + a.x - pin.x, disc.center.y + a.y - pin.y);
        return p.e + p.outputClearance - distance;
      };
      close(gap(0), p.outputClearance, 2e-13);
      close((gap(h) - gap(-h)) / (2 * h), -cross(a, contact.normal), 2e-7);
    }
  }
});

test('two-disc backlash endpoints satisfy every gap and motion just beyond either endpoint is blocked', () => {
  for (const outputCount of [3, 5, 6, 7]) for (const N of [12, 21]) for (const theta of [.137, 1.273, 6.41]) {
    const p = { ...DEFAULT_PARAMS, N, outputCount, profileClearance: .003, outputClearance: .007 };
    const state = evaluate(p, theta), b = state.backlash;
    const lower = numeric(b.lowerDegrees) / DEG, upper = numeric(b.upperDegrees) / DEG;
    close(numeric(b.outputDegrees), (upper - lower) * DEG, 1e-12);
    assert.ok(feasible(p, state, lower));
    assert.ok(feasible(p, state, upper));
    assert.ok(feasible(p, state, (lower + upper) / 2));
    assert.equal(feasible(p, state, lower - 1e-7), false);
    assert.equal(feasible(p, state, upper + 1e-7), false);
  }
});

test('calculated backlash scales with clearance, stays dimensionally invariant and excludes operating load or speed', () => {
  const p = { ...DEFAULT_PARAMS, outputCount: 5, profileClearance: .003, outputClearance: .007 };
  const theta = .981, reference = evaluate(p, theta).backlash;
  const twice = evaluate({ ...p, profileClearance: 2 * p.profileClearance, outputClearance: 2 * p.outputClearance }, theta).backlash;
  close(numeric(twice.outputDegrees), 2 * numeric(reference.outputDegrees), 1e-12);
  for (const q of [
    { ...p, rpm: 0, outputTorque: 0, phaseLoadShare: 0 },
    { ...p, rpm: -1200, outputTorque: 100, phaseLoadShare: 1 },
    { ...p, youngDisc: 2500, youngPin: 100000, frictionRing: .2, frictionOutput: .1 },
  ]) {
    const result = evaluate(q, theta).backlash;
    for (const key of ['outputDegrees', 'ringOnlyDegrees', 'outputOnlyDegrees', 'lowerDegrees', 'upperDegrees'] as const)
      close(numeric(result[key]), numeric(reference[key]), 1e-12);
  }
  for (const scale of [.01, 10]) {
    const q = { ...p };
    for (const key of ['R', 'rollerRadius', 'e', 'discThickness', 'discGap', 'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'profileClearance', 'outputClearance', 'bearingRadius'] as const) q[key] *= scale;
    close(numeric(evaluate(q, theta).backlash.outputDegrees), numeric(reference.outputDegrees), 1e-11);
  }
  const ringOnly = evaluate({ ...p, outputClearance: 0 }, theta).backlash;
  const outputOnly = evaluate({ ...p, profileClearance: 0 }, theta).backlash;
  close(numeric(reference.ringOnlyDegrees), numeric(ringOnly.outputDegrees), 1e-12);
  close(numeric(reference.outputOnlyDegrees), numeric(outputOnly.outputDegrees), 1e-12);
  assert.ok(numeric(reference.outputDegrees) >= numeric(ringOnly.outputDegrees));
  assert.ok(numeric(reference.outputDegrees) >= numeric(outputOnly.outputDegrees));
  for (const phase of [0, .137, .981, 1.51, 6.41]) {
    const initial = numeric(evaluate(p, phase).backlash.outputDegrees);
    for (const changed of [
      { ...p, profileClearance: p.profileClearance * 2 },
      { ...p, outputClearance: p.outputClearance * 2 },
    ]) assert.ok(numeric(evaluate(changed, phase).backlash.outputDegrees) >= initial - 1e-12);
  }
});

/** Exact circular-hole containment with discs locked; no linear levers used. */
function exactOutputOnlyWidth(p: Params, theta: number): number {
  const e = { x: p.e * Math.cos(theta), y: p.e * Math.sin(theta) };
  const permitted = (angle: number) => {
    for (const sign of [-1, 1]) for (let pin = 0; pin < p.outputCount; pin++) {
      const a = outputVector(p, theta, pin), moved = rotate(a, angle);
      const distance = Math.hypot(sign * e.x + a.x - moved.x, sign * e.y + a.y - moved.y);
      if (distance > p.e + p.outputClearance) return false;
    }
    return true;
  };
  const limit = (direction: number) => {
    let lower = 0, upper = 1e-6;
    while (permitted(direction * upper)) { upper *= 2; assert.ok(upper < .1); }
    for (let i = 0; i < 55; i++) {
      const middle = (lower + upper) / 2;
      if (permitted(direction * middle)) lower = middle; else upper = middle;
    }
    return (lower + upper) / 2;
  };
  return (limit(-1) + limit(1)) * DEG;
}

test('output-only estimate converges to exact circular-hole contact as clearance tends to zero', () => {
  for (const outputCount of [3, 5, 6]) for (const theta of [.139, 1.37]) {
    const errors: number[] = [];
    for (const clearance of [.001, .0001]) {
      const p = { ...DEFAULT_PARAMS, outputCount, profileClearance: 0, outputClearance: clearance };
      const firstOrder = numeric(evaluate(p, theta).backlash.outputDegrees);
      const exact = exactOutputOnlyWidth(p, theta);
      errors.push(Math.abs(firstOrder - exact));
      assert.ok(Math.abs(firstOrder - exact) / exact < .002);
    }
    // Quadratic truncation error should fall by about 100x for a 10x smaller gap.
    assert.ok(errors[1] < errors[0] / 50 + 1e-11, `Errors did not converge quadratically: ${errors}`);
  }
});

test('backlash summary covers displayed phases and includes the complete assembly repeat', () => {
  const p = { ...DEFAULT_PARAMS, outputCount: 5, profileClearance: .003, outputClearance: .007 };
  const analysis = analyze(p, 120), b = analysis.backlash;
  const minimum = numeric(b.minDegrees), maximum = numeric(b.maxDegrees), mean = numeric(b.meanDegrees);
  assert.ok(minimum >= 0 && maximum >= minimum && mean >= minimum && mean <= maximum);
  assert.ok(analysis.repeatInputRevolutions > 1);
  for (const state of analysis.cycle) {
    const value = numeric(state.backlash.outputDegrees);
    assert.ok(value >= minimum - 1e-12 && value <= maximum + 1e-12);
  }
});
