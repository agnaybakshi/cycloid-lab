import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, TAU, analyze, baseCurvatureExtrema, evaluate, geometry, hertzLineContact, norm, profileGeometry, profileLimits, profilePoint, rotate, sub, validate, type Params } from './model';

const close = (actual: number, expected: number, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected} (tolerance ${tolerance})`);
const p = { ...DEFAULT_PARAMS };

test('analytic profile closes and has exactly Z-fold rotational symmetry', () => {
  for (const N of [7, 10, 21, 40]) {
    const q = { ...p, N, e: p.R / N * 0.6, rollerRadius: 1 };
    for (const t of [0, 0.17, 1.246, 5.8]) {
      close(norm(sub(profilePoint(q, t), profilePoint(q, t + TAU))), 0, 2e-11);
      close(norm(sub(profilePoint(q, t + TAU / (N - 1)), rotate(profilePoint(q, t), TAU / (N - 1)))), 0, 2e-11);
    }
  }
});

test('analytic derivatives agree with independent central differences', () => {
  const h = 1e-5;
  for (const t of [0.019, 0.048, 0.131, 1.143]) {
    const g = profileGeometry(p, t), a = profilePoint(p, t - h), b = profilePoint(p, t + h);
    close(g.first.x, (b.x - a.x) / (2 * h), 1e-4);
    close(g.first.y, (b.y - a.y) / (2 * h), 1e-4);
    close(g.second.x, (b.x - 2 * g.point.x + a.x) / h ** 2, 0.003);
    close(g.second.y, (b.y - 2 * g.point.y + a.y) / h ** 2, 0.003);
    close(g.first.x * g.normal.x + g.first.y * g.normal.y, 0, 1e-10);
  }
});

test('Fusion source independent geometry fixtures match', () => {
  const q = { ...p, N: 11, R: 40, e: 2, rollerRadius: 5 };
  const fixtures = [[0, 33, 0], [Math.PI / 50, 33.909996225690826, 3.477014965014167],
    [Math.PI / 20, 35.11631786059916, 5.976577737071823], [Math.PI / 10, 35.18909110292067, 11.433628791873051]];
  for (const [t, x, y] of fixtures) { const point = profilePoint(q, t); close(point.x, x); close(point.y, y); }
});

test('paper geometry benchmark is reproduced without fitting reported pressure minimum', () => {
  const q = { ...p, N: 40, R: 82, rollerRadius: 3.5, e: 1.5 };
  let min = 90;
  for (let i = 0; i <= 20000; i++) min = Math.min(min, profileGeometry(q, i / 20000 * TAU / 39).pressureAngle);
  // Li et al. report 42.24 degrees; their stated geometry + Eq.(5) gives this value.
  // The discrepancy is recorded, not concealed by tuning the implementation.
  close(min, 41.842473, 0.00002);
  close(profileGeometry(q, 0).pressureAngle, 90);
  close(profileGeometry(q, Math.PI / 39).pressureAngle, 90);
});

test('every nominal ring contact is exactly tangent at arbitrary phases', () => {
  for (const theta of [0, 0.0123, 0.733, 2.47, TAU, 33.5]) {
    const s = evaluate(p, theta);
    for (const c of s.contacts) {
      const ring = { x: p.R * Math.cos(TAU * c.pin / p.N), y: p.R * Math.sin(TAU * c.pin / p.N) };
      close(norm(sub(ring, c.point)), p.rollerRadius, 1e-10);
      close((ring.x - c.point.x) / p.rollerRadius, c.normal.x, 1e-10);
      close((ring.y - c.point.y) / p.rollerRadius, c.normal.y, 1e-10);
    }
  }
});

test('eccentric centers oppose and indexed hole centers follow common output carrier', () => {
  for (const theta of [0, 0.1, 1.1, 5.37, 15.7]) {
    const s = evaluate(p, theta);
    close(s.discs[0].center.x + s.discs[1].center.x, 0, 1e-12);
    close(s.discs[0].center.y + s.discs[1].center.y, 0, 1e-12);
    for (const d of s.discs) for (let k = 0; k < p.outputCount; k++) {
      const localAngle = TAU * k / p.outputCount + d.localHolePhase;
      const local = { x: p.outputPitchRadius * Math.cos(localAngle), y: p.outputPitchRadius * Math.sin(localAngle) };
      const actual = rotate(local, d.rotation);
      const expected = { x: p.outputPitchRadius * Math.cos(TAU * k / p.outputCount + s.outputAngle), y: p.outputPitchRadius * Math.sin(TAU * k / p.outputCount + s.outputAngle) };
      close(norm(sub(actual, expected)), 0, 2e-12);
      const outContact = d.outputContacts[k];
      close(norm(sub(outContact.point, expected)), p.outputPinRadius, 2e-12);
    }
  }
});

test('both disc torque balances and all three force components close', () => {
  for (const rpm of [600, -600, 0]) for (const phaseLoadShare of [0, 0.35, 0.5, 1]) {
    const q = { ...p, rpm, phaseLoadShare }, s = evaluate(q, 0.617);
    close(s.torqueResidual, 0, 1e-10);
    for (const d of s.discs) {
      const force = { ...d.bearingReaction };
      for (const c of d.ringContacts) { force.x -= c.normal.x * c.force; force.y -= c.normal.y * c.force; }
      for (const c of d.outputContacts) { force.x += c.normal.x * c.force; force.y += c.normal.y * c.force; }
      close(norm(force), 0, 1e-10);
    }
  }
});

test('power conservation and loss-free speed/torque transformation', () => {
  const q = { ...p, frictionRing: 0, frictionOutput: 0, bearingFriction: 0, sealTorque: 0, churningCoeff: 0 };
  const ideal = evaluate(q, 0.9);
  close(ideal.efficiency!, 1);
  close(ideal.inputTorque!, p.outputTorque / (p.N - 1));
  close(ideal.outputRpm, -p.rpm / (p.N - 1));
  for (const theta of [0, 1.2, 4.7]) { const s = evaluate(p, theta); close(s.inputPower, s.outputPower + s.losses.total); }
  const stopped = evaluate({ ...p, rpm: 0 }, 0);
  assert.equal(stopped.efficiency, null); assert.equal(stopped.inputTorque, null); close(stopped.inputPower, 0);
});

test('dimension scaling gives area s², mass s³, inertia s⁵ and force 1/s at fixed torque', () => {
  const factor = 2, q = { ...p };
  for (const key of ['R', 'rollerRadius', 'e', 'discThickness', 'discGap', 'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'profileClearance', 'outputClearance', 'bearingRadius'] as const) q[key] *= factor;
  const a = geometry(p), b = geometry(q);
  close(b.area / a.area, factor ** 2, 1e-10);
  close(b.massPerDisc / a.massPerDisc, factor ** 3, 1e-10);
  close(b.polarInertia / a.polarInertia, factor ** 5, 1e-10);
  close(evaluate(q, 1).maxForce / evaluate(p, 1).maxForce, 1 / factor, 1e-10);
  close(b.pressureMin, a.pressureMin, 1e-10);
});

test('geometry validation rejects singular, overlapping and broken-through designs', () => {
  for (const q of [{ ...p, e: p.R / p.N }, { ...p, rollerRadius: 20 }, { ...p, N: 2.1 }, { ...p, outputPinRadius: 25 }, { ...p, R: NaN }, { ...p, R: 1e200 }, {} as Params]) {
    assert.ok(validate(q).some(i => i.severity === 'error'));
  }
  assert.deepEqual(validate(p).filter(i => i.severity === 'error'), []);
});

test('analytic curvature extrema enclose dense sampled values near shortening limit', () => {
  for (const shortening of [0.1, 0.6, 0.98]) {
    const q = { ...p, e: p.R / p.N * shortening };
    const ext = baseCurvatureExtrema(q);
    let min = Infinity, max = -Infinity;
    for (let i = 0; i <= 10000; i++) {
      const k = profileGeometry(q, i / 10000 * TAU / (q.N - 1)).baseCurvature;
      min = Math.min(min, k); max = Math.max(max, k);
      assert.ok(k >= ext.min - 1e-8 && k <= ext.max + 1e-8);
    }
    close(ext.min, min, 1e-5); close(ext.max, max, 1e-5);
  }
});

test('Hertz line-contact solution has correct force scaling and invalid-domain behavior', () => {
  const a = hertzLineContact(100, 5, 10, 100000), b = hertzLineContact(400, 5, 10, 100000);
  close(a.pressure!, Math.sqrt(100 * 100000 / (Math.PI * 10 * 5)));
  close(b.pressure! / a.pressure!, 2); close(b.halfWidth! / a.halfWidth!, 2);
  assert.equal(hertzLineContact(100, -5, 10, 100000).pressure, null);
  close(hertzLineContact(0, 5, 10, 100000).pressure!, 0);
});

test('assembly repeat includes carrier indexing and averaging converges under refinement', () => {
  const a = analyze(p, 120), b = analyze(p, 360);
  assert.equal(a.repeatInputRevolutions, 10); assert.equal(a.averagingSamples, 1200); assert.equal(b.averagingSamples, 3600);
  close(a.meanEfficiency!, b.meanEfficiency!, 1e-6);
  const start = evaluate(p, 0.49), end = evaluate(p, 0.49 + a.repeatInputRevolutions * TAU);
  close(start.losses.total, end.losses.total, 1e-9);
  close(start.maxForce, end.maxForce, 1e-9);
});

test('clearance affects profile geometry but does not silently pretend to solve load redistribution', () => {
  const q = { ...p, profileClearance: 0.03, outputClearance: 0.02 };
  const t = 0.17, a = profileGeometry(p, t), b = profileGeometry(q, t);
  close(norm(sub(a.point, b.point)), 0.03, 1e-12);
  assert.ok(validate(q).some(i => i.code === 'nominal-contact'));
  close(evaluate(q, 0.7).maxForce, evaluate(p, 0.7).maxForce);
});

test('analysis converges, reports finite values and displays both pressure ranges', () => {
  const a = analyze(p, 120), b = analyze(p, 240);
  assert.ok(a.meanEfficiency! > 0 && a.meanEfficiency! < 1);
  close(a.meanEfficiency!, b.meanEfficiency!, 0.0001);
  assert.ok(a.loadedPressureMin! >= a.geometry.pressureMin - 0.001);
  assert.ok(a.loadedPressureMax! <= 90);
  close(a.geometry.pressureMax, 90);
  assert.ok(a.peakHertzPressure! > 0 && a.peakBearingLoad > 0);
  const check = (value: unknown): void => {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
    else if (value && typeof value === 'object') for (const nested of Object.values(value)) check(nested);
  };
  check(a);
});

test('roller-dependent limits distinguish the 0.85 mm input cap from the actual undercut boundary', () => {
  const q = { ...p, N: 36, R: 34, rollerRadius: 2.5, e: .76,
    boreRadius: 10.5, outputPitchRadius: 22, outputPinRadius: 2.5 };
  const limits = profileLimits(q)!;
  close(limits.singularityE, 34 / 36);
  close(limits.undercutE, .7959161709085474, 1e-12);
  close(limits.marginE, .77817526351307, 1e-12);
  close(limits.currentOffsetFactor!, .09322408685550321, 1e-12);
  close(limits.minConvexRadius!, .2570207410236087, 1e-12);
  close(limits.maxNormalRelief!, .2570207410236087, 1e-12);
  assert.ok(validate({ ...q, e: limits.undercutE - 1e-7 }).every(i => i.severity !== 'error'));
  assert.ok(validate({ ...q, e: limits.undercutE + 1e-7 }).some(i => i.code === 'offset-cusp'));
  const allowedBySimpleCap = { ...q, e: .9 * q.R / q.N };
  close(allowedBySimpleCap.e, .85);
  assert.ok(profileLimits(allowedBySimpleCap)!.currentOffsetFactor! < 0);
  const invalid = validate(allowedBySimpleCap).find(i => i.code === 'offset-cusp');
  assert.ok(invalid?.message.includes('0.7959162'));
  assert.ok(invalid?.message.includes('0.85'));
});

test('normal relief tightens the cusp limit and near-cusp warnings remain distinct from invalid geometry', () => {
  const q = { ...p, N: 36, R: 34, rollerRadius: 2.5, e: .76,
    boreRadius: 10.5, outputPitchRadius: 22, outputPinRadius: 2.5 };
  const relieved = profileLimits({ ...q, profileClearance: .1 })!;
  close(relieved.undercutE, .7825532199789472, 1e-12);
  close(relieved.minConvexRadius!, .1570207410236087, 1e-12);
  assert.ok(!validate(q).some(i => i.code === 'near-cusp'));
  const near = validate({ ...q, e: .79 });
  assert.ok(near.some(i => i.code === 'near-cusp' && i.severity === 'warning'));
  assert.ok(!near.some(i => i.severity === 'error'));
  assert.ok(validate({ ...q, e: .79, profileClearance: .1 }).some(i => i.code === 'offset-cusp'));
  // The earlier design was accepted only micrometres from undercut; it now warns.
  assert.ok(validate({ ...q, R: 65, rollerRadius: 5, e: 1.491, outputPitchRadius: 38 })
    .some(i => i.code === 'near-cusp'));
});

test('limit calculation handles invalid entered values, small-e curvature and dimensional scaling', () => {
  assert.equal(profileLimits({ ...p, R: NaN }), null);
  assert.equal(profileLimits({ ...p, N: 1 }), null);
  assert.equal(profileLimits({ ...p, profileClearance: -1 }), null);
  const zero = profileLimits({ ...p, e: 0 })!;
  close(zero.currentOffsetFactor!, 1 - p.rollerRadius / p.R);
  const singular = profileLimits({ ...p, e: p.R / p.N })!;
  assert.equal(singular.currentOffsetFactor, null);
  assert.equal(singular.minConvexRadius, null);
  assert.ok(singular.undercutE < singular.singularityE);
  assert.equal(profileLimits({ ...p, rollerRadius: p.R })!.undercutE, 0);
  // Offset close to R reaches a boundary on the endpoint-curvature branch.
  const largeOffset = { ...p, rollerRadius: .96 * p.R };
  const endpoint = profileLimits(largeOffset)!;
  const k = baseCurvatureExtrema({ ...largeOffset, e: endpoint.undercutE }).max;
  close(1 - largeOffset.rollerRadius * k, 0, 1e-12);
  const doubled = profileLimits({ ...p, R: 2 * p.R, rollerRadius: 2 * p.rollerRadius, e: 2 * p.e })!;
  close(doubled.undercutE, 2 * profileLimits(p)!.undercutE, 1e-12);
  close(doubled.currentOffsetFactor!, profileLimits(p)!.currentOffsetFactor!, 1e-12);
});

test('plotted cycles include the actual 360 degree state and efficiency curves resolve low loads', () => {
  const a = analyze(p, 120), end = a.cycle.at(-1)!;
  assert.equal(a.cycle.length, 121);
  close(end.theta, TAU);
  close(end.losses.total, evaluate(p, TAU).losses.total, 1e-12);
  assert.ok(a.efficiencyVsLoad.length >= 61);
  assert.ok(a.efficiencyVsLoad[1].x < p.outputTorque / 100);
  const currentLoad = a.efficiencyVsLoad.find(v => v.x === p.outputTorque)!;
  close(currentLoad.efficiency!, a.meanEfficiency!, 1e-12);
  assert.equal(a.efficiencyVsLoad[0].efficiency, 0);
  assert.equal(a.efficiencyVsSpeed[0].efficiency, null);
  const ideal = analyze({ ...p, frictionRing: 0, frictionOutput: 0, bearingFriction: 0,
    sealTorque: 0, churningCoeff: 0 }, 12);
  assert.equal(ideal.efficiencyVsLoad[0].efficiency, null);
  for (const point of ideal.efficiencyVsLoad.slice(1)) close(point.efficiency!, 1);
});
