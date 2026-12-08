import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, profilePoint, validate, type Point } from './model';
import { adaptiveProfile, assemblyDrawing, smoothAssemblyDrawing, createDxf, createSvg, createProfileCsv, createDesignJson, parseDesignJson, createOpenScad, createFusionScript } from './export';

function segmentDistance(p: Point, a: Point, b: Point) {
  const x = b.x - a.x, y = b.y - a.y;
  const f = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y)));
  return Math.hypot(p.x - a.x - f * x, p.y - a.y - f * y);
}

test('adaptive export error bound contains independently oversampled chord errors', () => {
  for (const p of [DEFAULT_PARAMS, { ...DEFAULT_PARAMS, N: 11, R: 40, e: 2, rollerRadius: 5 }]) {
    const sample = adaptiveProfile(p, 0.003);
    assert.ok(sample.maxErrorBound <= sample.tolerance);
    assert.ok(sample.maxObservedError <= sample.maxErrorBound);
    assert.ok(sample.points.length > p.N * 8);
    assert.equal(sample.parameters[0], 0);
    let measured = 0;
    for (let i = 0; i < sample.points.length; i++) {
      const next = (i + 1) % sample.points.length;
      const start = sample.parameters[i];
      const end = next ? sample.parameters[next] : 2 * Math.PI;
      for (let k = 1; k < 12; k++) {
        const point = profilePoint(p, start + (end - start) * k / 12);
        measured = Math.max(measured, segmentDistance(point, sample.points[i], sample.points[next]));
      }
    }
    assert.ok(measured <= sample.maxErrorBound, `${measured} exceeds ${sample.maxErrorBound}`);
  }
});

test('DXF closes profile and declares mm while B holes have independent indexing', () => {
  const p = DEFAULT_PARAMS;
  const a = createDxf(p, { disc: 'A' });
  const b = createDxf(p, { disc: 'B' });
  assert.match(a, /\$INSUNITS\r\n\s*70\r\n4/);
  assert.match(a, /SPLINE/);
  assert.doesNotMatch(a, /LWPOLYLINE/);
  assert.match(a, /70\r\n11\r\n\s*71\r\n3/);
  assert.equal((a.match(/\r\nCIRCLE\r\n/g) || []).length, p.outputCount + 1);
  const circleCentres = (text: string) => [...text.matchAll(/AcDbCircle\r\n\s*10\r\n([^\r]+)\r\n\s*20\r\n([^\r]+)/g)].map(m => ({ x: Number(m[1]), y: Number(m[2]) }));
  const ca = circleCentres(a)[1], cb = circleCentres(b)[1];
  assert.equal(ca.x, p.outputPitchRadius);
  assert.equal(ca.y, 0);
  assert.ok(Math.abs(Math.atan2(cb.y, cb.x) - Math.PI / (p.N - 1)) < 1e-11);
});

test('SVG and CSV preserve scale and explicitly close the exported profile', () => {
  const svg = createSvg(DEFAULT_PARAMS);
  assert.match(svg, /width="[^"]+mm"/);
  assert.match(svg, /transform="scale\(1 -1\)"/);
  const rows = createProfileCsv(DEFAULT_PARAMS).trim().split('\r\n');
  const first = rows[1].split(','), last = rows.at(-1)!.split(',');
  assert.deepEqual(last.slice(2), first.slice(2));
  assert.ok(Math.abs(Number(last[1]) - 2 * Math.PI) < 1e-11);
});

test('design JSON round-trips and rejects invalid schemas, unknown fields and unsafe values', () => {
  const text = createDesignJson(DEFAULT_PARAMS);
  assert.deepEqual(parseDesignJson(text), DEFAULT_PARAMS);
  assert.throws(() => parseDesignJson('{"__proto__":{},"parameters":{}}'), /Unsupported/);
  const bad = JSON.parse(text);
  bad.parameters.N = 21.5;
  assert.throws(() => parseDesignJson(JSON.stringify(bad)), /integer/);
  bad.parameters.N = '21';
  assert.throws(() => parseDesignJson(JSON.stringify(bad)), /finite/);
  bad.parameters.N = 21;
  bad.parameters.untrusted = 10;
  assert.throws(() => parseDesignJson(JSON.stringify(bad)), /unknown/);
});

test('SCAD contains two indexed discs and an explicit approximation notice', () => {
  const scad = createOpenScad(DEFAULT_PARAMS);
  assert.match(scad, /positioned_disc\(0,0\)/);
  assert.match(scad, /positioned_disc\(180,disc_thickness/);
  assert.match(scad, /phase\/\(N-1\)/);
  assert.match(scad, /not an exact BREP\/STEP/);
});

test('default millimetre export stays within 0.001 mm after reducing CAD segment count', () => {
  for (const e of [.75, .79]) {
    const p = { ...DEFAULT_PARAMS, N: 36, R: 34, rollerRadius: 2.5, e,
      outputPitchRadius: 22, outputPinRadius: 2.5, boreRadius: 10.5 };
    const sample = adaptiveProfile(p);
    assert.equal(sample.tolerance, .001);
    assert.ok(sample.maxErrorBound <= .001);
    assert.ok(sample.points.length < sample.sourcePointCount / 2,
      'Certified simplification should remove the unnecessary dense-sampler vertices');
    const lobes = p.N - 1, perTooth = sample.points.length / lobes;
    assert.ok(Number.isInteger(perTooth));
    for (let tooth = 1; tooth < lobes; tooth++) for (let i = 0; i < perTooth; i++) {
      const a = sample.points[i], b = sample.points[tooth*perTooth+i], angle = tooth*2*Math.PI/lobes;
      assert.ok(Math.hypot(b.x-a.x*Math.cos(angle)+a.y*Math.sin(angle), b.y-a.x*Math.sin(angle)-a.y*Math.cos(angle)) < 2e-10,
        'Simplified near-cusp profile retains the repeated tooth geometry');
    }
    let independentlyObserved = 0;
    for (let i = 0; i < sample.points.length; i++) {
      const next = (i + 1) % sample.points.length;
      const start = sample.parameters[i], end = next ? sample.parameters[next] : 2 * Math.PI;
      for (let k = 1; k < 32; k++) independentlyObserved = Math.max(independentlyObserved,
        segmentDistance(profilePoint(p, start + (end - start) * k / 32), sample.points[i], sample.points[next]));
    }
    assert.ok(independentlyObserved <= sample.maxErrorBound);
    const rows = createProfileCsv(p).trim().split('\r\n').slice(1);
    for (const row of rows) for (const coordinate of row.split(',').slice(2))
      assert.match(coordinate, /^-?\d+\.\d{6,12}$/, 'Export coordinates keep at least six decimal places');
  }
});

test('coarse approximation cannot silently cut through an otherwise valid output hole', () => {
  const p = { ...DEFAULT_PARAMS, N: 36, R: 34, rollerRadius: 2.5, e: .01,
    outputPitchRadius: 28.979, outputPinRadius: 2.5, boreRadius: 10.5 };
  assert.deepEqual(validate(p).filter(issue => issue.severity === 'error'), []);
  assert.throws(() => createDxf(p, { tolerance: .25 }), /exported hole.*tolerance/);
  assert.doesNotThrow(() => createDxf(p, { tolerance: .001 }));
});

test('native Fusion fixed-spline export preserves all four part groups and explicit unit conversion', () => {
  const p = { ...DEFAULT_PARAMS, outputPinRadius: 3.123456789, outputClearance: .102345678 };
  const options = { tolerance: .001, inputAngle: .371 };
  const script = createFusionScript(p, options);
  const payload = JSON.parse(/DATA = json\.loads\(r'''([^]*?)'''\)/.exec(script)![1]);
  const {drawing,splines,spline} = smoothAssemblyDrawing(p, options);
  assert.equal(payload.units, 'mm');
  assert.equal(payload.profileBound, spline.maxErrorBound);
  assert.equal(payload.requestedTolerance, options.tolerance);
  assert.equal(payload.lobes, p.N - 1);
  assert.deepEqual(payload.groups.map((group: { name: string }) => group.name), ['DISC_A','DISC_B','RING_ROLLERS','OUTPUT_PINS']);
  for (const group of payload.groups) {
    const expected = drawing.entities.filter(entity => entity.layer === group.name);
    assert.equal(group.entities.length, expected.length);
    expected.forEach((entity, index) => {
      if (entity.kind === 'circle') {
        assert.deepEqual(group.entities[index].center, [entity.center.x, entity.center.y]);
        assert.equal(group.entities[index].radius, entity.radius);
      } else {
        assert.deepEqual(group.entities[index].points, splines[group.name].controlPoints.map(point => [point.x, point.y]));
        assert.deepEqual(group.entities[index].knots, splines[group.name].knots);
      }
    });
  }
  assert.match(script, /xy\[0\] \/ 10\.0, xy\[1\] \/ 10\.0/);
  assert.match(script, /entity\['radius'\] \/ 10\.0/);
  assert.match(script, /sketchFixedSplines\.addByNurbsCurve\(/);
  assert.match(script, /NurbsCurve3D\.createNonRational/);
  assert.match(script, /^# CycloidLabSmoothImport - fixed-nurbs-/);
  assert.match(script, /progress\.show\('Cycloid Lab - ' \+ EXPORTER_VERSION, 'Direct fixed-NURBS import'/);
  assert.doesNotMatch(script, /fit points; attempt|creating one fitted spline/);
  assert.doesNotMatch(script, /sketchFittedSplines\.add/);
  assert.doesNotMatch(script, /sketchLines\.add|lines\.addByTwoPoints/);
  assert.match(script, /documents\.add\(adsk\.core\.DocumentTypes\.FusionDesignDocumentType\)/);
  // Fusion's root component rejects the ordinary component name setter at runtime.
  assert.doesNotMatch(script, /^\s*(?:root|design\.rootComponent)\.name\s*=/m);
  assert.match(script, /if regions != expected/);
  assert.ok(!/^(?!#).*\b(?:import (?:requests|urllib|subprocess)|open\()/m.test(script));
  assert.throws(() => createFusionScript(p, { tolerance: .000001 }), /0\.00001/);
});
