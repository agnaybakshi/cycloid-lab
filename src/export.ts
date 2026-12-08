import { profilePoint, validate, type Params, type Point } from './model';
import { DXF_TEMPLATE } from './dxfTemplate';
import { createZip } from './zip';
import { renderFusionScript } from './fusionScript';
import { createCadSpline, flattenCadSpline, secondDerivativeBound, type CadSpline } from './cadSpline';

/** Smooth spline CAD exports and separate bounded-error polygon visual formats. */
export interface ExportOptions { disc?: 'A' | 'B'; tolerance?: number }
export interface AssemblyExportOptions {
  tolerance?: number;
  /** Assembly is a common-origin plan; parts separates the four component groups. */
  layout?: 'assembly' | 'parts';
  /** Input-shaft angle in radians. Used only for the assembled plan. */
  inputAngle?: number;
}
export type DrawingEntity =
  | { kind: 'polyline'; layer: string; points: Point[]; closed: true }
  | { kind: 'circle'; layer: string; center: Point; radius: number };
export interface AssemblyDrawing {
  units: 'mm';
  layout: 'assembly' | 'parts';
  inputAngle: number;
  entities: DrawingEntity[];
  /** Origin and rotation of each component group, in drawing coordinates. */
  placements: { layer: string; origin: Point; rotation: number }[];
  bounds: { min: Point; max: Point };
  sample: SampledProfile;
}
export interface SampledProfile {
  points: Point[];
  parameters: number[];
  tolerance: number;
  maxErrorBound: number;
  maxObservedError: number;
  /** Vertices before certified simplification; polygon formats use points.length. */
  sourcePointCount: number;
}
const TAU = 2 * Math.PI;
const PARAMETER_KEYS = [
  'N', 'R', 'rollerRadius', 'e', 'discThickness', 'discGap', 'outputCount',
  'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'profileClearance',
  'outputClearance', 'rpm', 'outputTorque', 'youngDisc', 'youngPin',
  'poissonDisc', 'poissonPin', 'density', 'frictionRing', 'frictionOutput',
  'bearingFriction', 'bearingRadius', 'sealTorque', 'churningCoeff', 'phaseLoadShare',
] as const;

function valid(p: Params) {
  const errors = validate(p).filter(item => item.severity === 'error');
  if (errors.length) throw new Error(errors.map(item => item.message).join(' '));
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const f = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
  return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy);
}

/**
 * Remove unnecessary polygon vertices while bounding every source segment's
 * distance to the replacement chord. Distance to a convex segment is convex,
 * so checking both endpoints bounds the whole source segment. Adding this to
 * the original curve-to-polygon bound bounds the final curve-to-chord error.
 * Tooth boundaries are retained; the closed endpoint is never duplicated.
 */
function simplifyProfile(points: Point[], parameters: number[], toothStarts: number[], allowance: number) {
  const closed = [...points, points[0]], keep = new Set<number>([0]);
  let maximum = 0;
  const starts = [...toothStarts, points.length];
  for (let tooth = 0; tooth < starts.length - 1; tooth++) {
    const pending: [number, number][] = [[starts[tooth], starts[tooth + 1]]];
    while (pending.length) {
      const [start, end] = pending.pop()!;
      let largest = 0, index = start;
      for (let i = start + 1; i < end; i++) {
        const distance = distanceToSegment(closed[i], closed[start], closed[end]);
        if (distance > largest) { largest = distance; index = i; }
      }
      if (largest > allowance && end - start > 1) {
        pending.push([start, index], [index, end]);
      } else {
        keep.add(start); if (end < points.length) keep.add(end);
        maximum = Math.max(maximum, largest);
      }
    }
  }
  const indices = [...keep].sort((a, b) => a - b);
  return { points: indices.map(i => points[i]), parameters: indices.map(i => parameters[i]), bound: maximum };
}

/** Reject finite-tolerance polygons that cannot be extruded with their holes. */
function checkExportTopology(p: Params, points: Point[], holeMargin = 0) {
  const count = points.length;
  const extent = points.reduce((v, point) => Math.max(v, Math.abs(point.x), Math.abs(point.y)), 0);
  const cellSize = Math.max(1e-6, 2 * extent / Math.sqrt(count));
  const buckets = new Map<string, number[]>();
  const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const intersects = (a: Point, b: Point, c: Point, d: Point) => {
    const epsilon = 1e-12 * Math.max(1, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(d.x - c.x, d.y - c.y));
    const on = (v: Point, start: Point, end: Point) => v.x >= Math.min(start.x,end.x) - 1e-12
      && v.x <= Math.max(start.x,end.x) + 1e-12 && v.y >= Math.min(start.y,end.y) - 1e-12 && v.y <= Math.max(start.y,end.y) + 1e-12;
    const ca = cross(a,b,c), da = cross(a,b,d), ac = cross(c,d,a), bc = cross(c,d,b);
    return (ca * da < 0 && ac * bc < 0)
      || (Math.abs(ca) <= epsilon && on(c,a,b)) || (Math.abs(da) <= epsilon && on(d,a,b))
      || (Math.abs(ac) <= epsilon && on(a,c,d)) || (Math.abs(bc) <= epsilon && on(b,c,d));
  };
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % count];
    if (Math.hypot(a.x-b.x,a.y-b.y) <= 1e-9) throw new Error('Profile contains a segment below CAD resolution. Move away from the cusp limit.');
    const x0 = Math.floor(Math.min(a.x,b.x)/cellSize), x1 = Math.floor(Math.max(a.x,b.x)/cellSize);
    const y0 = Math.floor(Math.min(a.y,b.y)/cellSize), y1 = Math.floor(Math.max(a.y,b.y)/cellSize);
    const candidates = new Set<number>(), keys: string[] = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${x},${y}`; keys.push(key);
      for (const j of buckets.get(key) ?? []) candidates.add(j);
    }
    for (const j of candidates) {
      if (j === i - 1 || (i === count - 1 && j === 0)) continue;
      if (intersects(a,b,points[j],points[(j+1)%count]))
        throw new Error('Exported profile crosses itself at this tolerance. Reduce the export tolerance or move away from the cusp limit.');
    }
    for (const key of keys) { const bucket = buckets.get(key) ?? []; bucket.push(i); buckets.set(key,bucket); }
  }
  const inside = (point: Point) => {
    let result = false;
    for (let i = 0, j = count - 1; i < count; j = i++) {
      const a = points[i], b = points[j];
      if ((a.y > point.y) !== (b.y > point.y)
        && point.x < (b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x) result = !result;
    }
    return result;
  };
  const circles = [...holes(p,'A'),...holes(p,'B')].map(center => ({ center, radius: holeRadius(p) }));
  if (p.boreRadius > 0) circles.push({ center: { x: 0, y: 0 }, radius: p.boreRadius });
  for (const circle of circles) {
    let closest = Infinity;
    for (let i = 0; i < count; i++) closest = Math.min(closest, distanceToSegment(circle.center,points[i],points[(i+1)%count]));
    if (!inside(circle.center) || closest <= circle.radius + holeMargin + 1e-10)
      throw new Error('An exported hole touches or crosses the disc outline at this tolerance. Reduce the export tolerance or increase the ligament.');
  }
}

/** Closed profile; last point is intentionally not repeated. All lengths in mm. */
export function adaptiveProfile(p: Params, tolerance = 0.001): SampledProfile {
  valid(p);
  if (!Number.isFinite(tolerance) || tolerance < 0.00001 || tolerance > 0.25) {
    throw new Error('Export tolerance must be between 0.00001 and 0.25 mm.');
  }
  const points: Point[] = [], parameters: number[] = [], toothStarts: number[] = [];
  let maxErrorBound = 0, maxObservedError = 0;
  // Reserve a separate, explicit part of the error budget for simplification.
  const target = tolerance * 0.45;
  const segment = (a: number, b: number, pa: Point, pb: Point, depth: number) => {
    const bound = secondDerivativeBound(p, a, b) * (b - a) ** 2 / 8;
    const q1 = profilePoint(p, a + (b - a) / 4);
    const mid = profilePoint(p, (a + b) / 2);
    const q3 = profilePoint(p, a + 3 * (b - a) / 4);
    const observed = Math.max(distanceToSegment(q1, pa, pb), distanceToSegment(mid, pa, pb), distanceToSegment(q3, pa, pb));
    if (bound > target || observed > target) {
      if (depth >= 25 || points.length > 250000) throw new Error('Export exceeded 250,000 vertices. Relax the tolerance or change the near-singular geometry.');
      segment(a, (a + b) / 2, pa, mid, depth + 1);
      segment((a + b) / 2, b, mid, pb, depth + 1);
    } else {
      points.push(pa); parameters.push(a);
      maxErrorBound = Math.max(maxErrorBound, bound);
      maxObservedError = Math.max(maxObservedError, observed);
    }
  };
  const initial = 8 * (p.N - 1);
  for (let i = 0; i < initial; i++) {
    if (i % 8 === 0) toothStarts.push(points.length);
    const a = TAU * i / initial, b = TAU * (i + 1) / initial;
    segment(a, b, profilePoint(p, a), profilePoint(p, b), 0);
  }
  const simplified = simplifyProfile(points, parameters, toothStarts, tolerance * 0.999 - maxErrorBound);
  checkExportTopology(p, simplified.points);
  // Report observations of the final chords, not of the discarded dense mesh.
  maxObservedError = 0;
  for (let i = 0; i < simplified.points.length; i++) {
    const next = (i + 1) % simplified.points.length;
    const start = simplified.parameters[i], end = next ? simplified.parameters[next] : TAU;
    for (let k = 1; k < 8; k++) maxObservedError = Math.max(maxObservedError,
      distanceToSegment(profilePoint(p, start + (end - start) * k / 8), simplified.points[i], simplified.points[next]));
  }
  return { points: simplified.points, parameters: simplified.parameters, tolerance,
    maxErrorBound: maxErrorBound + simplified.bound + 1e-9, maxObservedError, sourcePointCount: points.length };
}

// Keep at least six visible decimal places and up to twelve coordinate places.
// Calculations retain JavaScript's full double precision; this is serialization.
const number = (x: number) => (Math.abs(x) < 5e-13 ? 0 : x).toFixed(12).replace(/(\.\d{6}\d*?)0+$/, '$1');
const holeRadius = (p: Params) => p.outputPinRadius + p.e + p.outputClearance;
function holes(p: Params, disc: 'A' | 'B') {
  const phase = disc === 'B' ? Math.PI / (p.N - 1) : 0;
  return Array.from({ length: p.outputCount }, (_, k) => ({
    x: p.outputPitchRadius * Math.cos(TAU * k / p.outputCount + phase),
    y: p.outputPitchRadius * Math.sin(TAU * k / p.outputCount + phase),
  }));
}

const transformed = (point: Point, origin: Point, angle: number): Point => ({
  x: origin.x + point.x * Math.cos(angle) - point.y * Math.sin(angle),
  y: origin.y + point.x * Math.sin(angle) + point.y * Math.cos(angle),
});

function discEntities(p: Params, sample: SampledProfile, disc: 'A' | 'B', origin: Point, angle: number): DrawingEntity[] {
  const layer = `DISC_${disc}`;
  const entities: DrawingEntity[] = [{ kind: 'polyline', layer, closed: true,
    points: sample.points.map(point => transformed(point, origin, angle)) }];
  // One layer per complete part: Fusion's One Sketch per Layer must keep holes
  // with their outer boundary so that extrusion recognises the cut-outs.
  if (p.boreRadius > 0) entities.push({ kind: 'circle', layer, center: origin, radius: p.boreRadius });
  for (const point of holes(p, disc)) entities.push({ kind: 'circle', layer,
    center: transformed(point, origin, angle), radius: holeRadius(p) });
  return entities;
}

function drawingBounds(entities: DrawingEntity[]): AssemblyDrawing['bounds'] {
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const entity of entities) {
    if (entity.kind === 'circle') {
      left = Math.min(left, entity.center.x - entity.radius); right = Math.max(right, entity.center.x + entity.radius);
      bottom = Math.min(bottom, entity.center.y - entity.radius); top = Math.max(top, entity.center.y + entity.radius);
    } else for (const point of entity.points) {
      left = Math.min(left, point.x); right = Math.max(right, point.x);
      bottom = Math.min(bottom, point.y); top = Math.max(top, point.y);
    }
  }
  return { min: { x: left, y: bottom }, max: { x: right, y: top } };
}

/** Common geometry for DXF, SVG and a preview. Only rigid transforms follow sampling. */
export function assemblyDrawing(p: Params, options: AssemblyExportOptions = {}): AssemblyDrawing {
  const layout = options.layout ?? 'assembly';
  if (layout !== 'assembly' && layout !== 'parts') throw new Error('Choose assembly or parts drawing layout.');
  if (options.inputAngle !== undefined && !Number.isFinite(options.inputAngle)) throw new Error('Input angle must be finite radians.');
  const sample = adaptiveProfile(p, options.tolerance);
  const inputAngle = layout === 'assembly' ? options.inputAngle ?? 0 : 0;
  const extent = sample.points.reduce((largest, point) => Math.max(largest, Math.hypot(point.x, point.y)),
    Math.max(p.R + p.rollerRadius, p.outputPitchRadius + p.outputPinRadius));
  const spacing = 2 * extent + Math.max(10, 2 * p.rollerRadius);
  const placements: AssemblyDrawing['placements'] = layout === 'parts' ? [
    { layer: 'DISC_A', origin: { x: 0, y: 0 }, rotation: 0 },
    { layer: 'DISC_B', origin: { x: spacing, y: 0 }, rotation: 0 },
    { layer: 'RING_ROLLERS', origin: { x: 0, y: -spacing }, rotation: 0 },
    { layer: 'OUTPUT_PINS', origin: { x: spacing, y: -spacing }, rotation: 0 },
  ] : [
    ...([0, 1] as const).map(disc => {
      const phase = inputAngle + disc * Math.PI;
      return { layer: disc ? 'DISC_B' : 'DISC_A', origin: { x: p.e * Math.cos(phase), y: p.e * Math.sin(phase) }, rotation: -phase / (p.N - 1) };
    }),
    { layer: 'RING_ROLLERS', origin: { x: 0, y: 0 }, rotation: 0 },
    { layer: 'OUTPUT_PINS', origin: { x: 0, y: 0 }, rotation: -inputAngle / (p.N - 1) },
  ];
  const entities: DrawingEntity[] = [
    ...discEntities(p, sample, 'A', placements[0].origin, placements[0].rotation),
    ...discEntities(p, sample, 'B', placements[1].origin, placements[1].rotation),
  ];
  for (const [placement, count, pitchRadius, radius] of [
    [placements[2], p.N, p.R, p.rollerRadius],
    [placements[3], p.outputCount, p.outputPitchRadius, p.outputPinRadius],
  ] as const) {
    for (let k = 0; k < count; k++) entities.push({ kind: 'circle', layer: placement.layer, radius,
      center: transformed({ x: pitchRadius * Math.cos(TAU * k / count), y: pitchRadius * Math.sin(TAU * k / count) }, placement.origin, placement.rotation) });
  }
  return { units: 'mm', layout, inputAngle, entities, placements, bounds: drawingBounds(entities), sample };
}

/** Complete AutoCAD 2000 structure; Fusion rejects otherwise readable minimal files. */
function drawingDxf(entities: DrawingEntity[], comment: string, splines: Record<string, CadSpline>) {
  const bounds = drawingBounds(entities);
  let next: number = DXF_TEMPLATE.firstEntityHandle;
  const handle = () => (next++).toString(16).toUpperCase();
  const codes: (string | number)[] = [999, comment];
  for (const entity of entities) {
    codes.push(0, entity.kind === 'polyline' ? 'SPLINE' : 'CIRCLE', 5, handle(),
      330, DXF_TEMPLATE.modelSpaceHandle, 100, 'AcDbEntity', 8, entity.layer);
    if (entity.kind === 'polyline') {
      const spline = splines[entity.layer];
      if (!spline) throw new Error('Missing smooth CAD outline. Segmented DXF fallback is disabled.');
      codes.push(100, 'AcDbSpline', 210, 0, 220, 0, 230, 1,
        70, 11, 71, 3, 72, spline.knots.length, 73, spline.controlPoints.length, 74, 0,
        42, '0.00000000000001', 43, '0.0000000001', 44, '0.0000000001');
      // Knot parameters are not millimetre dimensions. Keep full double
      // precision so small nonuniform intervals and the periodic seam survive.
      for (const knot of spline.knots) codes.push(40, knot.toPrecision(17));
      for (const point of spline.controlPoints) codes.push(10, number(point.x), 20, number(point.y), 30, 0);
    } else codes.push(100, 'AcDbCircle', 10, number(entity.center.x), 20, number(entity.center.y), 30, 0, 40, number(entity.radius));
  }
  const prefix = DXF_TEMPLATE.prefix
    .replace('{{HANDSEED}}', next.toString(16).toUpperCase())
    .replace('{{MIN_X}}', number(bounds.min.x)).replace('{{MIN_Y}}', number(bounds.min.y))
    .replace('{{MAX_X}}', number(bounds.max.x)).replace('{{MAX_Y}}', number(bounds.max.y));
  const entityText = codes.map((value, i) => i % 2 === 0 ? String(value).padStart(3) : String(value)).join('\r\n') + '\r\n';
  return prefix + entityText + DXF_TEMPLATE.suffix;
}

export function createDxf(p: Params, options: ExportOptions = {}) {
  const disc = options.disc ?? 'A';
  const sample = adaptiveProfile(p, options.tolerance);
  const spline = checkedCadSpline(p, options.tolerance);
  return drawingDxf(discEntities(p, sample, disc, { x: 0, y: 0 }, 0),
    `Cycloid Lab disc ${disc}; mm; ONE closed periodic cubic SPLINE; deviation bound ${number(spline.maxErrorBound)} mm; exact circles.`,
    { [`DISC_${disc}`]: spline });
}

function checkedCadSpline(p: Params, tolerance?: number) {
  const spline = createCadSpline(p,tolerance), polygon = flattenCadSpline(spline);
  checkExportTopology(p,polygon.points,polygon.maxErrorBound);
  return spline;
}

/** The same control geometry is used in DXF and in Fusion, with no refitting. */
export function smoothAssemblyDrawing(p: Params, options: AssemblyExportOptions = {}) {
  const drawing = assemblyDrawing(p, options), spline = checkedCadSpline(p, options.tolerance);
  const splines: Record<string, CadSpline> = {};
  for (const {layer, origin, rotation} of drawing.placements) if (layer.startsWith('DISC_')) {
    splines[layer] = { ...spline, controlPoints: spline.controlPoints.map(point => transformed(point, origin, rotation)) };
  }
  return { drawing, splines, spline };
}

export const DXF_PARTS = ['DISC_A', 'DISC_B', 'RING_ROLLERS', 'OUTPUT_PINS'] as const;
export type DxfPart = typeof DXF_PARTS[number];
export interface PartDxfOptions { tolerance?: number; inputAngle?: number }
export interface PartDxfFile { name: string; content: string; part: DxfPart }
const partFileNames: Record<DxfPart, string> = {
  DISC_A: 'cycloid-disc-A.dxf', DISC_B: 'cycloid-disc-B.dxf',
  RING_ROLLERS: 'ring-rollers.dxf', OUTPUT_PINS: 'output-pins.dxf',
};
/** Separate complete parts, all in the same assembled XY coordinate system. */
export function createPartDxfFiles(p: Params, options: PartDxfOptions = {}): PartDxfFile[] {
  const {drawing, splines, spline} = smoothAssemblyDrawing(p, { ...options, layout: 'assembly' });
  return DXF_PARTS.map(part => ({ part, name: partFileNames[part],
    content: drawingDxf(drawing.entities.filter(entity => entity.layer === part),
      `Cycloid Lab ${part} only; mm; common assembly origin; input angle ${number(drawing.inputAngle)} rad; closed periodic cubic SPLINE; deviation bound ${number(spline.maxErrorBound)} mm; exact circles. Import into its own sketch.`, splines),
  }));
}
export function createPartDxf(p: Params, part: DxfPart, options: PartDxfOptions = {}): string {
  const file = createPartDxfFiles(p, options).find(item => item.part === part);
  if (!file) throw new Error('Choose a DXF part: Disc A, Disc B, ring rollers or output pins.');
  return file.content;
}
export function createDxfReadme(p: Params, options: PartDxfOptions = {}): string {
  return `Cycloid Lab - four separate DXF parts\n\nUnits: millimetres. Input phase: ${number(options.inputAngle ?? 0)} radians.\nAll files use the same assembly origin and XY axes. Keep insertion offsets at zero.\n\ncycloid-disc-A.dxf: Disc A outline, bore and ${p.outputCount} output holes.\ncycloid-disc-B.dxf: Disc B outline, bore and ${p.outputCount} correctly indexed output holes.\nring-rollers.dxf: ${p.N} ring roller outside circles.\noutput-pins.dxf: ${p.outputCount} output roller outside circles.\n\nFusion: Insert each file into a separate sketch. Do not combine the files in one sketch.\nExtrude A from z=0 by ${number(p.discThickness)} mm.\nExtrude B from z=${number(p.discThickness + p.discGap)} mm by ${number(p.discThickness)} mm.\nRoller circles specify outside contact diameters, not bearing bores or race details.\n\nEach cycloid outline is ONE closed periodic cubic SPLINE (requested profile tolerance ${number(options.tolerance ?? .001)} mm). Holes and roller/pin outlines are exact CIRCLE entities. Do not explode the spline into line segments. The Fusion script imports identical spline geometry directly. Download fresh exports: old polyline DXFs are not converted automatically.\n`;
}
export function createDxfBundle(p: Params, options: PartDxfOptions = {}): Uint8Array<ArrayBuffer> {
  const files = createPartDxfFiles(p, options);
  return createZip([...files, { name: 'README.txt', content: createDxfReadme(p, options) }]);
}

/** Native Fusion: identical periodic NURBS geometry, without a fit-point solver. */
export function createFusionScript(p: Params, options: AssemblyExportOptions = {}) {
  const requestedTolerance = options.tolerance ?? .001;
  if (!Number.isFinite(requestedTolerance) || requestedTolerance < .00001 || requestedTolerance > .25)
    throw new Error('Fusion spline check tolerance must be between 0.00001 and 0.25 mm.');
  const {drawing, splines, spline} = smoothAssemblyDrawing(p, options);
  return renderFusionScript({
    units: 'mm', layout: drawing.layout, inputAngle: drawing.inputAngle,
    thickness: p.discThickness, discBStart: p.discThickness + p.discGap,
    lobes: p.N - 1, requestedTolerance, profileBound: spline.maxErrorBound,
    groups: drawing.placements.map(({ layer }) => ({ name: layer,
      entities: drawing.entities.filter(entity => entity.layer === layer).map(entity => entity.kind === 'circle'
        ? { kind: 'circle' as const, center: [entity.center.x, entity.center.y], radius: entity.radius }
        : { kind: 'spline' as const, knots: splines[layer].knots,
          points: splines[layer].controlPoints.map(point => [point.x, point.y]) }) })),
  });
}

export function createAssemblySvg(p: Params, options: AssemblyExportOptions = {}) {
  const drawing = assemblyDrawing(p, options);
  const padding = 2;
  const left = drawing.bounds.min.x - padding, top = -drawing.bounds.max.y - padding;
  const width = drawing.bounds.max.x - drawing.bounds.min.x + 2 * padding;
  const height = drawing.bounds.max.y - drawing.bounds.min.y + 2 * padding;
  const groups = drawing.placements.map(({ layer }) => {
    const color = layer === 'DISC_A' ? '#008c82' : layer === 'DISC_B' ? '#d87640' : layer === 'RING_ROLLERS' ? '#52666e' : '#5464a8';
    const paths = drawing.entities.filter(entity => entity.layer === layer).map(entity => entity.kind === 'circle'
      ? `<circle cx="${number(entity.center.x)}" cy="${number(entity.center.y)}" r="${number(entity.radius)}"/>`
      : `<path d="${entity.points.map((point, i) => `${i ? 'L' : 'M'}${number(point.x)} ${number(point.y)}`).join(' ')} Z"/>`);
    return `<g id="${layer}" stroke="${color}">\n${paths.join('\n')}\n</g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${number(width)}mm" height="${number(height)}mm" viewBox="${number(left)} ${number(top)} ${number(width)} ${number(height)}">\n<title>Cycloidal Lab two-disc ${drawing.layout} drawing - millimetres</title>\n<desc>Both cycloidal discs, ${p.N} ring roller outside circles and ${p.outputCount} output pin outside circles. Profile deviation bound ${number(drawing.sample.maxErrorBound)} mm. Positive Y upward; SVG view is inverted to preserve this convention. ${drawing.layout === 'assembly' ? 'Plan projection only; the discs overlap because they occupy separate axial planes. Do not extrude all overlapping loops as one sketch.' : 'Component groups are separated for individual sketch extrusion. Their separation is drawing layout, not assembly position.'} For Fusion, import each separate part DXF into its own sketch, or use the smooth-spline script. No bearing bores or race details are specified by this file.</desc>\n<g transform="scale(1 -1)" fill="none" stroke-width="0.08">\n${groups.join('\n')}\n</g>\n</svg>\n`;
}

export function createSvg(p: Params, options: ExportOptions = {}) {
  const disc = options.disc ?? 'A';
  const sample = adaptiveProfile(p, options.tolerance);
  const extent = sample.points.reduce((largest, point) => Math.max(largest, Math.hypot(point.x, point.y)), 0) + 1;
  const path = sample.points.map((point, i) => `${i ? 'L' : 'M'}${number(point.x)} ${number(point.y)}`).join(' ') + ' Z';
  const circles = holes(p, disc).map(point => `<circle cx="${number(point.x)}" cy="${number(point.y)}" r="${number(holeRadius(p))}"/>`);
  if (p.boreRadius > 0) circles.unshift(`<circle cx="0" cy="0" r="${number(p.boreRadius)}"/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${number(2 * extent)}mm" height="${number(2 * extent)}mm" viewBox="${number(-extent)} ${number(-extent)} ${number(2 * extent)} ${number(2 * extent)}">\n<title>Cycloidal Lab disc ${disc} - millimetres</title>\n<desc>Profile polygon deviation bound ${number(sample.maxErrorBound)} mm. Positive Y is upward. Output-hole indexing is ${disc === 'B' ? number(180 / (p.N - 1)) : '0'} degrees. SVG importers may interpret units differently: verify a known dimension after import.</desc>\n<g transform="scale(1 -1)" fill="none" stroke="black" stroke-width="0.02">\n<path d="${path}"/>\n${circles.join('\n')}\n</g>\n</svg>\n`;
}

export function createProfileCsv(p: Params, options: ExportOptions = {}) {
  const sample = adaptiveProfile(p, options.tolerance);
  const rows = ['point_index,parameter_rad,x_mm,y_mm'];
  [...sample.points, sample.points[0]].forEach((point, index) => {
    rows.push(`${index},${number(index === sample.points.length ? TAU : sample.parameters[index])},${number(point.x)},${number(point.y)}`);
  });
  return rows.join('\r\n') + '\r\n';
}

export function createDesignJson(p: Params) {
  valid(p);
  const parameters = Object.fromEntries(PARAMETER_KEYS.map(key => [key, p[key]]));
  return JSON.stringify({ format: 'cycloidal-lab-design', version: 1, units: 'mm-N-s-MPa-kg', parameters }, null, 2) + '\n';
}

export function parseDesignJson(text: string): Params {
  if (text.length > 100000) throw new Error('The design file is too large.');
  let parsed: unknown;
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('This is not a valid JSON design file.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected a Cycloidal Lab design object.');
  const object = parsed as Record<string, unknown>;
  const allowed = ['format', 'version', 'units', 'parameters'];
  if (Object.keys(object).some(key => !allowed.includes(key)) || object.format !== 'cycloidal-lab-design' || object.version !== 1 || object.units !== 'mm-N-s-MPa-kg') {
    throw new Error('Unsupported design schema or units. Export a version 1 Cycloidal Lab design.');
  }
  const parameters = object.parameters;
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) throw new Error('The design parameters are missing.');
  const input = parameters as Record<string, unknown>;
  if (Object.keys(input).length !== PARAMETER_KEYS.length || Object.keys(input).some(key => !(PARAMETER_KEYS as readonly string[]).includes(key))) {
    throw new Error('The design contains missing or unknown parameter names.');
  }
  const clean: Record<string, number> = {};
  for (const key of PARAMETER_KEYS) {
    const value = input[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Parameter ${key} must be a finite number.`);
    clean[key] = value;
  }
  const result = clean as unknown as Params;
  valid(result);
  return result;
}

export function createOpenScad(p: Params, options: ExportOptions = {}) {
  const sample = adaptiveProfile(p, options.tolerance);
  const tolerance = options.tolerance ?? 0.001;
  const maximumRadius = Math.max(p.rollerRadius, holeRadius(p), p.outputPinRadius, p.boreRadius);
  const circleSegments = Math.max(48, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - tolerance * 0.5 / maximumRadius))));
  const args = sample.parameters.map(t => number(t * 180 / Math.PI)).join(',');
  return `// Cycloidal Lab: two-phase geometric assembly, millimetres.\n// Analytic profile evaluated at adaptively selected parameters.\n// For this exported design the profile chord deviation is <= ${number(sample.maxErrorBound)} mm.\n// Changing R, N, e, roller_radius or clearance invalidates that tolerance bound.\n// Regenerate in the simulator after changing geometry. This is not an exact BREP/STEP export.\n// Ring, output pins and two discs only; no housing, shafts, fasteners or bearing internals.\n// Circular geometry is tessellated by OpenSCAD. F6 renders solids; export each disc separately.\n\nN=${p.N}; R=${number(p.R)}; e=${number(p.e)};\nroller_radius=${number(p.rollerRadius)}; clearance=${number(p.profileClearance)};\ndisc_thickness=${number(p.discThickness)}; disc_gap=${number(p.discGap)};\noutput_count=${p.outputCount}; output_pitch_radius=${number(p.outputPitchRadius)};\noutput_pin_radius=${number(p.outputPinRadius)}; output_clearance=${number(p.outputClearance)};\nbore_radius=${number(p.boreRadius)};\ninput_angle=0; // degrees\nexploded_gap=0; // visual extra separation only\npart="assembly"; // "assembly", "disc_A", "disc_B"\n$fn=${circleSegments};\nprofile_parameters=[${args}];\n\nfunction profile(t) = let(\n  nx=R*cos(t)-N*e*cos(N*t), ny=R*sin(t)-N*e*sin(N*t),\n  speed=sqrt(nx*nx+ny*ny), d=roller_radius+clearance\n) [R*cos(t)-e*cos(N*t)-d*nx/speed, R*sin(t)-e*sin(N*t)-d*ny/speed];\n\nmodule disc(phase=0) {\n  linear_extrude(height=disc_thickness) difference() {\n    polygon(points=[for(t=profile_parameters) profile(t)]);\n    if(bore_radius>0) circle(r=bore_radius);\n    for(k=[0:output_count-1])\n      rotate(k*360/output_count+phase/(N-1))\n        translate([output_pitch_radius,0]) circle(r=output_pin_radius+e+output_clearance);\n  }\n}\n\nmodule positioned_disc(phase,z) {\n  translate([e*cos(input_angle+phase),e*sin(input_angle+phase),z])\n    rotate([0,0,-(input_angle+phase)/(N-1)]) disc(phase);\n}\n\nif(part=="disc_A") disc(0);\nelse if(part=="disc_B") disc(180);\nelse {\n  height=2*disc_thickness+disc_gap+exploded_gap;\n  color([0.25,0.65,0.9]) positioned_disc(0,0);\n  color([0.93,0.58,0.25]) positioned_disc(180,disc_thickness+disc_gap+exploded_gap);\n  color([0.62,0.66,0.72]) for(k=[0:N-1])\n    translate([R*cos(k*360/N),R*sin(k*360/N),0]) cylinder(r=roller_radius,h=height);\n  color([0.70,0.76,0.82]) for(k=[0:output_count-1])\n    rotate([0,0,k*360/output_count-input_angle/(N-1)])\n      translate([output_pitch_radius,0,0]) cylinder(r=output_pin_radius,h=height);\n}\n`;
}

export function downloadFile(name: string, content: string | Uint8Array, mime = 'text/plain;charset=utf-8') {
  const bytes = typeof content === 'string' ? content : new Uint8Array(content).buffer;
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.style.display = 'none';
  // Some browsers ignore clicks on detached anchors. Do not revoke a large
  // CAD blob before the browser has had a chance to start its download.
  document.body.appendChild(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
