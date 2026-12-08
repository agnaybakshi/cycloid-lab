import { profilePoint, validate, type Params, type Point } from './model';

const TAU = 2 * Math.PI;
export const MAX_CAD_SPANS = 16384;
export interface CadSpline {
  degree: 3;
  periodic: true;
  controlPoints: Point[];
  knots: number[];
  spanCount: number;
  tolerance: number;
  maxErrorBound: number;
  maxObservedError: number;
}

function cosineRange(a: number, b: number) {
  let low = Math.min(Math.cos(a), Math.cos(b)), high = Math.max(Math.cos(a), Math.cos(b));
  if (Math.ceil(a / TAU) <= Math.floor(b / TAU)) high = 1;
  if (Math.ceil((a - Math.PI) / TAU) <= Math.floor((b - Math.PI) / TAU)) low = -1;
  return { low, high };
}

/** Conservative |q''(t)| bound, including the roller normal offset. */
export function secondDerivativeBound(p: Params, start: number, end: number) {
  const n = p.N, range = cosineRange((n - 1) * start, (n - 1) * end);
  const speed = Math.sqrt(Math.max(0, p.R ** 2 + (n * p.e) ** 2 - 2 * p.R * n * p.e * range.high));
  const accel2 = p.R ** 2 + (n ** 2 * p.e) ** 2 - 2 * p.R * n ** 2 * p.e * range.low;
  const jerk = Math.sqrt(p.R ** 2 + (n ** 3 * p.e) ** 2 - 2 * p.R * n ** 3 * p.e * range.low);
  if (!(speed > 0)) throw new Error('The profile has a zero-speed generating curve.');
  return (Math.sqrt(Math.max(0, accel2)) + (p.rollerRadius + p.profileClearance)
    * (jerk / speed + 2 * accel2 / speed ** 2)) * (1 + 1e-12);
}

/** Solve cyclic (C[i-1] + 4 C[i] + C[i+1]) / 6 = Q[i]. */
function periodicPoles(points: Point[]): Point[] {
  const n = points.length;
  const solve = (rhs: number[]) => {
    const diagonal = Array<number>(n).fill(4), r = rhs.slice();
    diagonal[0] = 8; diagonal[n - 1] = 4.25;
    for (let i = 1; i < n; i++) { const f = 1 / diagonal[i - 1]; diagonal[i] -= f; r[i] -= f * r[i - 1]; }
    r[n - 1] /= diagonal[n - 1];
    for (let i = n - 2; i >= 0; i--) r[i] = (r[i] - r[i + 1]) / diagonal[i];
    return r;
  };
  const u = Array<number>(n).fill(0); u[0] = -4; u[n - 1] = 1;
  const z = solve(u);
  const axes = (['x', 'y'] as const).map(axis => {
    const x = solve(points.map(p => 6 * p[axis]));
    const factor = (x[0] - x[n - 1] / 4) / (1 + z[0] - z[n - 1] / 4);
    return x.map((value, i) => value - factor * z[i]);
  });
  return points.map((_, i) => ({ x: axes[0][i], y: axes[1][i] }));
}

/** Standard uniform cubic B-spline, local span coordinate u in [0,1]. */
export function evaluateCadSpline(spline: Pick<CadSpline, 'controlPoints'>, span: number, u: number): Point {
  const weights = [(1-u)**3, 3*u**3-6*u*u+4, -3*u**3+3*u*u+3*u+1, u**3];
  const result = { x: 0, y: 0 };
  for (let k = 0; k < 4; k++) {
    result.x += weights[k] * spline.controlPoints[span + k].x / 6;
    result.y += weights[k] * spline.controlPoints[span + k].y / 6;
  }
  return result;
}

/** Bounded tessellation for topology checks only; never written as CAD edges. */
export function flattenCadSpline(spline: CadSpline) {
  const points: Point[] = [], budget = spline.tolerance / 16;
  let maxErrorBound = 0;
  for (let i=0; i<spline.spanCount; i++) {
    const c = spline.controlPoints.slice(i,i+4);
    const second = Math.max(Math.hypot(c[0].x-2*c[1].x+c[2].x,c[0].y-2*c[1].y+c[2].y),
      Math.hypot(c[1].x-2*c[2].x+c[3].x,c[1].y-2*c[2].y+c[3].y));
    const divisions = Math.max(2,Math.ceil(Math.sqrt(second/(8*budget))));
    if (points.length+divisions > 250000) throw new Error('Smooth profile topology check exceeds 250,000 samples. Increase export tolerance.');
    maxErrorBound = Math.max(maxErrorBound,second/(8*divisions**2)+1e-9);
    for (let j=0; j<divisions; j++) points.push(evaluateCadSpline(spline,i,j/divisions));
  }
  return {points,maxErrorBound};
}

/**
 * ONE C2 periodic cubic curve, shared verbatim by DXF and Fusion. Not a polygon.
 * Refine until the continuous error bound fits 95% of the requested tolerance:
 * |S-q| <= max(endpoint errors) + (sup|S''|+sup|q''|) h^2/8.
 * Each certification interval stays inside one spline span. S'' is linear there.
 * Tooth rotational symmetry reduces certification work; measured pole symmetry
 * error is explicitly added to the bound, along with a numerical reserve.
 */
export function createCadSpline(p: Params, tolerance = .001): CadSpline {
  const errors = validate(p).filter(issue => issue.severity === 'error');
  if (errors.length) throw new Error(errors.map(issue => issue.message).join(' '));
  if (!Number.isFinite(tolerance) || tolerance < .00001 || tolerance > .25)
    throw new Error('Export tolerance must be between 0.00001 and 0.25 mm.');
  const lobes = p.N - 1;
  const maxPerTooth = Math.floor(MAX_CAD_SPANS / lobes), budget = tolerance * .95;
  // Always try the last whole-tooth resolution that fits the limit. Geometric
  // growth alone used to jump over it (for example, 12,375 -> 18,585 spans).
  const resolutions: number[] = [];
  for (let value = 16; value < maxPerTooth; value = Math.ceil(value * 1.5)) resolutions.push(value);
  resolutions.push(maxPerTooth);
  for (const perTooth of resolutions) {
    const n = perTooth * lobes, step = TAU / n;
    const poles = periodicPoles(Array.from({ length: n }, (_, i) => profilePoint(p, i * step)));
    const controlPoints = [poles[n-1], ...poles, poles[0], poles[1]];
    const spline: CadSpline = { degree: 3, periodic: true, controlPoints, spanCount: n,
      knots: Array.from({ length: n+7 }, (_, i) => i), tolerance, maxObservedError: 0, maxErrorBound: 0 };
    let symmetryError = 0;
    for (let tooth = 1; tooth < lobes; tooth++) {
      const angle = tooth * TAU / lobes, co = Math.cos(angle), si = Math.sin(angle);
      for (let i = 0; i < perTooth; i++) symmetryError = Math.max(symmetryError,
        Math.hypot(poles[i].x*co-poles[i].y*si-poles[tooth*perTooth+i].x,
          poles[i].x*si+poles[i].y*co-poles[tooth*perTooth+i].y));
    }
    const reserve = symmetryError + 1e-9;
    const error = (span: number, u: number) => {
      const s = evaluateCadSpline(spline, span, u), q = profilePoint(p, (span+u)*step);
      const value = Math.hypot(s.x-q.x, s.y-q.y);
      spline.maxObservedError = Math.max(spline.maxObservedError, value);
      return value;
    };
    for (let i = 0; i < perTooth; i++) for (let j = 0; j < 8; j++) error(i, j/8);
    // Sampling is only an early rejection, never the acceptance test. The old
    // tolerance/4 filter unnecessarily rejected curves that met the real bound.
    if (spline.maxObservedError + reserve >= budget) continue;
    let failed = false;
    for (let i = 0; i < perTooth && !failed; i++) {
      const c = controlPoints.slice(i, i+4);
      const second = (u: number) => Math.hypot(
        (1-u)*(c[0].x-2*c[1].x+c[2].x)+u*(c[1].x-2*c[2].x+c[3].x),
        (1-u)*(c[0].y-2*c[1].y+c[2].y)+u*(c[1].y-2*c[2].y+c[3].y)) / step**2;
      const pending = [{ a: 0, b: 1, ea: error(i,0), eb: error(i,1), depth: 0 }];
      while (pending.length) {
        const {a,b,ea,eb,depth} = pending.pop()!;
        const bound = Math.max(ea,eb) + reserve + (secondDerivativeBound(p,(i+a)*step,(i+b)*step)
          + Math.max(second(a),second(b))) * ((b-a)*step)**2 / 8;
        if (bound <= budget) { spline.maxErrorBound = Math.max(spline.maxErrorBound,bound); continue; }
        const mid = (a+b)/2, em = error(i,mid);
        if (em + reserve >= budget || depth >= 22) { failed = true; break; }
        pending.push({a,b:mid,ea,eb:em,depth:depth+1}, {a:mid,b,ea:em,eb,depth:depth+1});
      }
    }
    if (!failed) return spline;
  }
  throw new Error(`Cannot certify a ${tolerance} mm smooth profile within the ${MAX_CAD_SPANS.toLocaleString('en-US')}-span export limit. This is a software complexity limit, not a gear-validity verdict. Try a larger export tolerance; this changes approximation accuracy, not running clearance. More lobes, a larger profile or sharper curvature need more spans. A span is a section of one spline, not a separate CAD face.`);
}
