import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, type Params, type Point } from './model';
import { assemblyDrawing, createPartDxfFiles, createPartDxf, createDxfBundle, createAssemblySvg, createDxf } from './export';
import { evaluateCadSpline } from './cadSpline';

type Tag = [number, string];
type Entity = { type: string; tags: Tag[] };
const example: Params = { ...DEFAULT_PARAMS, N: 36, R: 34, rollerRadius: 2.5, e: .75,
  outputCount: 6, outputPitchRadius: 22, outputPinRadius: 2.5, boreRadius: 10.5, discThickness: 5 };
function tags(text: string): Tag[] {
  const lines = text.trimEnd().split(/\r?\n/);
  assert.equal(lines.length % 2, 0, 'Every DXF group code must have one value');
  const pairs: Tag[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    assert.match(lines[i], /^\s*\d+$/, 'DXF group code must be an integer');
    pairs.push([Number(lines[i]), lines[i + 1]]);
  }
  return pairs;
}
function entities(text: string): Entity[] {
  const pairs = tags(text), result: Entity[] = [];
  let inEntities = false, current: Entity | null = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, value] = pairs[i];
    if (code === 0 && value === 'SECTION') { inEntities = pairs[i + 1]?.[1] === 'ENTITIES'; continue; }
    if (!inEntities) continue;
    if (code === 0) {
      if (current) result.push(current);
      if (value === 'ENDSEC') { inEntities = false; current = null; }
      else current = { type: value, tags: [] };
    } else current?.tags.push([code, value]);
  }
  return result;
}
const textValue = (entity: Entity, code: number) => entity.tags.find(([key]) => key === code)?.[1] ?? '';
const value = (entity: Entity, code: number) => Number(textValue(entity, code));
const layer = (entity: Entity) => textValue(entity, 8);
const circles = (es: Entity[], name: string) => es.filter(entity => entity.type === 'CIRCLE' && layer(entity) === name);
const center = (entity: Entity): Point => ({ x: value(entity, 10), y: value(entity, 20) });
const close = (actual: number, expected: number, tolerance = 2e-10) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
function vertices(entity: Entity) {
  const x = entity.tags.filter(([code]) => code === 10).map(([, v]) => Number(v));
  const y = entity.tags.filter(([code]) => code === 20).map(([, v]) => Number(v));
  assert.equal(x.length, y.length);
  return x.map((xx, i) => ({ x: xx, y: y[i] }));
}
test('four independent DXFs each contain exactly one complete part with their own valid document structure', () => {
  const files = createPartDxfFiles(example, { tolerance: .001 });
  assert.deepEqual(files.map(file => file.name), ['cycloid-disc-A.dxf', 'cycloid-disc-B.dxf', 'ring-rollers.dxf', 'output-pins.dxf']);
  assert.deepEqual(files.map(file => file.part), ['DISC_A', 'DISC_B', 'RING_ROLLERS', 'OUTPUT_PINS']);
  const all: Entity[] = [];
  for (const file of files) {
    const dxf = file.content, es = entities(dxf), allTags = tags(dxf);
    assert.match(dxf, /\$ACADVER\r\n\s*1\r\nAC1015/);
    assert.match(dxf, /\$INSUNITS\r\n\s*70\r\n4/);
    assert.deepEqual([...new Set(es.map(layer))], [file.part], 'One component per DXF, never both overlapping discs');
    const expectedCount = file.part.startsWith('DISC_') ? example.outputCount + 2 : file.part === 'RING_ROLLERS' ? example.N : example.outputCount;
    assert.equal(es.length, expectedCount);
    const declaredLayers = allTags.flatMap(([code, name], i) => code === 0 && name === 'LAYER'
      ? [allTags.slice(i + 1).find(([c]) => c === 2)?.[1]] : []);
    for (const name of ['0', file.part]) assert.ok(declaredLayers.includes(name));
    const handles = allTags.filter(([code], i) => (code === 5 || code === 105) && allTags[i - 1]?.[1] !== '$HANDSEED').map(([, h]) => h);
    assert.equal(new Set(handles).size, handles.length, 'Handles must be unique within each independent file');
    assert.equal(allTags.filter(([code, name]) => code === 0 && name === 'LAYOUT').length, 2);
    assert.ok(allTags.some(([code, name]) => code === 3 && name === 'ACAD_LAYOUT'));
    assert.ok(allTags.some(([code, name]) => code === 9 && name === '$HANDSEED'));
    assert.ok(!dxf.includes('{{'));
    assert.equal(dxf, createPartDxf(example, file.part, { tolerance: .001 }));
    for (const entity of es) {
      assert.ok(textValue(entity, 5)); assert.ok(textValue(entity, 330));
      if (entity.type === 'SPLINE') {
        const points = vertices(entity);
        assert.equal(value(entity, 70), 11);
        assert.equal(value(entity, 71), 3);
        assert.equal(value(entity, 72), points.length+4);
        assert.equal(value(entity, 73), points.length);
        assert.ok(points.length > example.N * 8);
        for (let i = 0; i < points.length; i++) {
          const a = points[i], b = points[(i + 1) % points.length];
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1e-9, 'No zero-length profile segments');
        }
      } else assert.equal(entity.type, 'CIRCLE');
    }
    all.push(...es);
  }
  assert.equal(all.filter(entity => entity.type === 'SPLINE').length, 2);
  for (const part of ['DISC_A', 'DISC_B']) assert.equal(circles(all, part).length, 1 + example.outputCount);
  assert.equal(circles(all, 'RING_ROLLERS').length, example.N);
  assert.equal(circles(all, 'OUTPUT_PINS').length, example.outputCount);
  const zip = createDxfBundle(example, { tolerance: .001 });
  assert.ok(zip instanceof Uint8Array && zip.length > 0);
  assert.deepEqual(Array.from(zip.subarray(0, 4)), [0x50, 0x4b, 0x03, 0x04]);
  // Python's independent zipfile reader verifies CRCs, directory and bytes in validate-dxf.py.
});

test('exported assembled holes follow one output carrier and opposing eccentric centres at nonzero input angles', () => {
  for (const theta of [0, .37, 2.19]) {
    const es = createPartDxfFiles(example, { inputAngle: theta, tolerance: .001 }).flatMap(file => entities(file.content));
    const output = circles(es, 'OUTPUT_PINS');
    for (let k = 0; k < output.length; k++) {
      const angle = 2 * Math.PI * k / example.outputCount - theta / (example.N - 1);
      close(value(output[k], 10), example.outputPitchRadius * Math.cos(angle));
      close(value(output[k], 20), example.outputPitchRadius * Math.sin(angle));
      close(value(output[k], 40), example.outputPinRadius);
    }
    for (const [disc, name] of ['DISC_A', 'DISC_B'].entries()) {
      const cs = circles(es, name), angle = theta + disc * Math.PI;
      const expected = { x: example.e * Math.cos(angle), y: example.e * Math.sin(angle) };
      close(value(cs[0], 10), expected.x); close(value(cs[0], 20), expected.y); close(value(cs[0], 40), example.boreRadius);
      for (let k = 0; k < example.outputCount; k++) {
        const hole = center(cs[k + 1]), pin = center(output[k]);
        close(hole.x - pin.x, expected.x); close(hole.y - pin.y, expected.y);
        close(Math.hypot(hole.x - pin.x, hole.y - pin.y), example.e);
        close(value(cs[k + 1], 40), example.outputPinRadius + example.e + example.outputClearance);
      }
      // Independent closed-form point at parameter zero, before rigid placement.
      const profile = es.find(entity => entity.type === 'SPLINE' && layer(entity) === name)!;
      const poles = vertices(profile);
      const knots = profile.tags.filter(([code]) => code === 40).map(([,v]) => Number(v));
      const first = evaluateCadSpline({controlPoints:poles,knots},0,0), localX = example.R - example.e - example.rollerRadius - example.profileClearance;
      const rotation = -angle / (example.N - 1);
      close(first.x, expected.x + localX * Math.cos(rotation));
      close(first.y, expected.y + localX * Math.sin(rotation));
    }
    circles(es, 'RING_ROLLERS').forEach((ring, k) => {
      close(value(ring, 10), example.R * Math.cos(2 * Math.PI * k / example.N));
      close(value(ring, 20), example.R * Math.sin(2 * Math.PI * k / example.N));
      close(value(ring, 40), example.rollerRadius);
    });
  }
});

test('single-disc DXF retains holes and separate-part exporters reject invalid settings', () => {
  for (const disc of ['A', 'B'] as const) {
    const es = entities(createDxf(example, { disc, tolerance: .01 }));
    assert.deepEqual([...new Set(es.map(layer))], [`DISC_${disc}`]);
    assert.equal(es.length, example.outputCount + 2);
  }
  assert.throws(() => createPartDxfFiles(example, { inputAngle: NaN }), /finite radians/);
  assert.throws(() => createPartDxf(example, 'unknown' as 'DISC_A'), /part|component/i);
  assert.throws(() => createPartDxfFiles({ ...example, e: .85 }), /cusp|undercut/);
});

test('assembly SVG exports both discs and all exact circles with millimetre dimensions and a correct Y-flipped view box', () => {
  for (const layout of ['assembly', 'parts'] as const) {
    const svg = createAssemblySvg(example, { layout, tolerance: .01 });
    assert.match(svg, /width="[^"]+mm" height="[^"]+mm"/);
    assert.match(svg, /transform="scale\(1 -1\)"/);
    assert.equal((svg.match(/<path /g) ?? []).length, 2);
    assert.equal((svg.match(/<circle /g) ?? []).length, 2 * (example.outputCount + 1) + example.N + example.outputCount);
    for (const name of ['DISC_A', 'DISC_B', 'RING_ROLLERS', 'OUTPUT_PINS']) assert.match(svg, new RegExp(`id="${name}"`));
    const box = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
    const b = assemblyDrawing(example, { layout, tolerance: .01 }).bounds;
    assert.ok(box[0] <= b.min.x && box[0] + box[2] >= b.max.x);
    assert.ok(box[1] <= -b.max.y && box[1] + box[3] >= -b.min.y);
  }
});
