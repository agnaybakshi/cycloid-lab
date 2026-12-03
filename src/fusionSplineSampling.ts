/** Point selection only: Fusion must check its own actual fitted geometry. */
export type XY = readonly [number, number];
const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function tridiagonal(lower: number[], diagonal: number[], upper: number[], rhs: number[]) {
  const n = diagonal.length, d = diagonal.slice(), r = rhs.slice();
  for (let i = 1; i < n; i++) {
    const ratio = lower[i] / d[i - 1];
    d[i] -= ratio * upper[i - 1]; r[i] -= ratio * r[i - 1];
  }
  const solution = Array<number>(n);
  solution[n - 1] = r[n - 1] / d[n - 1];
  for (let i = n - 2; i >= 0; i--) solution[i] = (r[i] - upper[i] * solution[i + 1]) / d[i];
  if (solution.some(value => !Number.isFinite(value))) throw new Error('Degenerate periodic spline point spacing.');
  return solution;
}

/** Periodic chord-length cubic interpolant, solved with a cyclic tridiagonal system. */
export function periodicCubic(points: readonly XY[]) {
  const n = points.length;
  if (n < 4) throw new Error('A closed cubic fit needs at least four distinct points.');
  const spans = points.map((p, i) => distance(p, points[(i + 1) % n]));
  if (spans.some(span => !(span > 1e-10))) throw new Error('Duplicate points in periodic spline fit.');
  const lower = spans.map((_, i) => spans[(i + n - 1) % n]);
  const upper = spans.slice(), diagonal = spans.map((h, i) => 2 * (h + lower[i]));
  const corner = spans[n - 1], gamma = -diagonal[0];
  const reduced = diagonal.slice();
  reduced[0] -= gamma; reduced[n - 1] -= corner * corner / gamma;
  const rankOne = Array<number>(n).fill(0); rankOne[0] = gamma; rankOne[n - 1] = corner;
  const correction = tridiagonal(lower, reduced, upper, rankOne);
  const denominator = 1 + correction[0] + corner * correction[n - 1] / gamma;
  const second = [0, 1].map(axis => {
    const rhs = points.map((p, i) => 6 * ((points[(i + 1) % n][axis] - p[axis]) / spans[i]
      - (p[axis] - points[(i + n - 1) % n][axis]) / lower[i]));
    const result = tridiagonal(lower, reduced, upper, rhs);
    const factor = (result[0] + corner * result[n - 1] / gamma) / denominator;
    return result.map((value, i) => value - factor * correction[i]);
  });
  const evaluate = (index: number, u: number): XY => {
    const j = (index + 1) % n, v = 1 - u, h2 = spans[index] ** 2 / 6;
    return [0, 1].map(axis => v * points[index][axis] + u * points[j][axis]
      + h2 * ((v ** 3 - v) * second[axis][index] + (u ** 3 - u) * second[axis][j])) as unknown as XY;
  };
  return { evaluate, spans, second };
}

function segmentDistance(point: XY, a: XY, b: XY) {
  const dx = b[0] - a[0], dy = b[1] - a[1], length2 = dx * dx + dy * dy;
  const u = length2 ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length2)) : 0;
  return Math.hypot(point[0] - a[0] - u * dx, point[1] - a[1] - u * dy);
}

function nearest(point: XY, polygon: readonly XY[]) {
  let result = Infinity;
  for (let i = 1; i < polygon.length; i++) result = Math.min(result, segmentDistance(point, polygon[i - 1], polygon[i]));
  return result;
}

function hasRepeatedTooth(points: readonly XY[], lobes: number) {
  if (points.length % lobes !== 0) return false;
  const count = points.length / lobes;
  const centre = points.reduce((sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length], [0, 0]);
  const tolerance = Math.max(1e-8, distance(points[0], centre as unknown as XY) * 1e-9);
  for (let tooth = 1; tooth < lobes; tooth++) {
    const angle = tooth * 2 * Math.PI / lobes, co = Math.cos(angle), si = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const x = points[i][0] - centre[0], y = points[i][1] - centre[1];
      if (distance([centre[0] + co * x - si * y, centre[1] + si * x + co * y], points[tooth * count + i]) > tolerance) return false;
    }
  }
  return true;
}

function seedPoints(reference: readonly XY[], period: number, tolerance: number) {
  const keep = new Set<number>([0]);
  const pending: [number, number][] = [[0, period]];
  while (pending.length) {
    const [a, b] = pending.pop()!;
    let worst = 0, index = a;
    for (let i = a + 1; i < b; i++) {
      const error = segmentDistance(reference[i], reference[a], reference[b % reference.length]);
      if (error > worst) { worst = error; index = i; }
    }
    if (worst > tolerance && b - a > 1) {
      keep.add(index); pending.push([a, index], [index, b]);
    }
  }
  // Sparse nearly circular profiles still need enough points for a regular cubic seed.
  if (keep.size < 8) for (let i = 0; i < 8; i++) keep.add(Math.floor(i * period / 8));
  return [...keep].sort((a, b) => a - b);
}

export interface FusionFitPlan {
  levels: number[][];
  proxySampledErrorMm: number;
  proxyTargetMm: number;
  usedToothSymmetry: boolean;
}

/**
 * Adaptively insert calculated points at the largest proxy error in each interval.
 * The proxy interpolates the same points as Fusion, but is NOT Autodesk's algorithm.
 * Its sampled error only guides point placement. Native validation remains mandatory.
 */
export function planFusionFit(reference: readonly XY[], lobes: number, targetMm: number): FusionFitPlan {
  const maxPoints = 4096, repeated = hasRepeatedTooth(reference, lobes);
  const repetitions = repeated ? lobes : 1, period = reference.length / repetitions;
  const expand = (local: number[]) => Array.from({ length: repetitions }, (_, tooth) => local.map(i => tooth * period + i)).flat();
  const capLocal = Math.floor(maxPoints / repetitions);
  let local = seedPoints(reference, period, targetMm * 30);
  if (local.length > capLocal) throw new Error('The smooth profile needs too many fit points. Increase the export tolerance or move away from the cusp limit.');
  const proxyTarget = targetMm / 4, strokeBudget = targetMm / 40;
  let checked = Infinity;
  for (let iteration = 0; iteration < 14; iteration++) {
    const indices = expand(local), fit = periodicCubic(indices.map(i => reference[i]));
    const additions: { index: number; error: number }[] = [];
    checked = 0;
    for (let interval = 0; interval < local.length; interval++) {
      const a = local[interval], b = local[interval + 1] ?? period;
      const j = (interval + 1) % indices.length;
      const curvatureBound = Math.max(Math.hypot(fit.second[0][interval], fit.second[1][interval]),
        Math.hypot(fit.second[0][j], fit.second[1][j])) * fit.spans[interval] ** 2;
      const segments = Math.max(8, Math.ceil(Math.sqrt(curvatureBound / (8 * strokeBudget))));
      if (segments > 4096) throw new Error('The spline sampling limit was exceeded near a sharp profile feature.');
      const curve = Array.from({ length: segments + 1 }, (_, sample) => fit.evaluate(interval, sample / segments));
      const referenceSegment = Array.from({ length: b - a + 1 }, (_, i) => reference[(a + i) % reference.length]);
      let worst = 0, worstIndex = Math.floor((a + b) / 2);
      for (let i = a + 1; i < b; i++) {
        const error = nearest(reference[i], curve);
        if (error > worst) { worst = error; worstIndex = i; }
      }
      let reverse = 0;
      for (const point of curve) reverse = Math.max(reverse, nearest(point, referenceSegment));
      const intervalError = Math.max(worst, reverse) + strokeBudget;
      checked = Math.max(checked, intervalError);
      if (intervalError > proxyTarget && b - a > 1) additions.push({ index: worstIndex, error: intervalError });
    }
    if (checked <= proxyTarget) break;
    if (!additions.length || local.length >= capLocal) {
      throw new Error('The smooth profile could not meet the spline preparation target within 4096 fit points. Increase export tolerance slightly.');
    }
    additions.sort((a, b) => b.error - a.error);
    const next = new Set(local);
    for (const addition of additions) {
      if (next.size >= capLocal) break;
      next.add(addition.index);
    }
    if (next.size === local.length) throw new Error('Spline point refinement stalled. Increase export tolerance slightly.');
    local = [...next].sort((a, b) => a - b);
  }
  if (checked > proxyTarget) throw new Error('Spline point refinement did not converge. Increase export tolerance slightly.');
  const levels = [expand(local)];
  // Native Fusion can parameterize differently: provide up to two bounded denser retries.
  for (let retry = 0; retry < 2 && local.length < capLocal; retry++) {
    const candidates = local.map((a, i) => {
      const b = local[i + 1] ?? period, middle = Math.floor((a + b) / 2);
      let error = 0;
      for (let k = a + 1; k < b; k++) error = Math.max(error, segmentDistance(reference[k], reference[a], reference[b % reference.length]));
      return { index: middle, error, available: middle > a };
    }).filter(item => item.available).sort((a, b) => b.error - a.error);
    const next = new Set(local);
    for (const candidate of candidates) {
      if (next.size >= capLocal) break;
      next.add(candidate.index);
    }
    if (next.size === local.length) break;
    local = [...next].sort((a, b) => a - b); levels.push(expand(local));
  }
  return { levels, proxySampledErrorMm: checked, proxyTargetMm: proxyTarget, usedToothSymmetry: repeated };
}
