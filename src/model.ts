/**
 * Two-disc fixed-ring cycloidal reducer. Geometry is analytical; load sharing
 * and losses are explicitly a nominal-contact, quasi-static screening model.
 * Units: mm, N, N m, rpm, MPa, kg/m^3, W; angles radians except named pressure angles (degrees).
 * References and derivations: docs/research-notes.md and docs/fusion-review.md.
 */
import { calculateBacklash, type BacklashState, type BacklashSummary } from './backlash';

export interface Params {
  N: number; R: number; rollerRadius: number; e: number;
  discThickness: number; discGap: number; outputCount: number;
  outputPitchRadius: number; outputPinRadius: number; boreRadius: number;
  profileClearance: number; outputClearance: number; rpm: number; outputTorque: number;
  youngDisc: number; youngPin: number; poissonDisc: number; poissonPin: number; density: number;
  frictionRing: number; frictionOutput: number; bearingFriction: number; bearingRadius: number;
  sealTorque: number; churningCoeff: number; phaseLoadShare: number;
}
export const DEFAULT_PARAMS: Params = {
  N: 21, R: 45, rollerRadius: 3, e: 1.3, discThickness: 6, discGap: 1,
  outputCount: 6, outputPitchRadius: 25, outputPinRadius: 4, boreRadius: 8,
  profileClearance: 0, outputClearance: 0, rpm: 600, outputTorque: 30,
  youngDisc: 210000, youngPin: 210000, poissonDisc: 0.3, poissonPin: 0.3, density: 7850,
  frictionRing: 0.03, frictionOutput: 0.03, bearingFriction: 0.002,
  bearingRadius: 8, sealTorque: 0.015, churningCoeff: 0.000001, phaseLoadShare: 0.5,
};
export interface Point { x: number; y: number }
export interface ValidationIssue { severity: 'error' | 'warning'; code: string; message: string }
export interface ProfileLimits {
  /** Generating-curve singularity, e = R/N. This is not the roller-offset limit. */
  singularityE: number;
  /** Cusp boundary for the physical roller radius plus the specified normal relief. */
  undercutE: number;
  /** Eccentricity at the declared geometric offset-factor margin, not a load rating. */
  marginE: number;
  requiredOffsetFactor: number;
  currentOffsetFactor: number | null;
  /** Base minimum convex radius minus total offset; negative means offset foldover. */
  minConvexRadius: number | null;
  /** Maximum total normal relief at the current e, not additional relief to add. */
  maxNormalRelief: number | null;
}
export interface ProfileGeometry {
  point: Point; normal: Point; tangent: Point; first: Point; second: Point;
  curvature: number; radiusOfCurvature: number | null; baseCurvature: number;
  offsetFactor: number; pressureAngle: number;
}
export interface GeometryMetrics {
  lobes: number; ratio: number; shortening: number; outputHoleRadius: number;
  minRadius: number; maxRadius: number; outerDiameter: number; ringOuterDiameter: number;
  area: number; grossArea: number; perimeter: number; volume: number; massPerDisc: number;
  polarInertia: number; minCurvatureRadius: number | null; minOffsetFactor: number;
  minLigament: number; boreLigament: number; holeBoreLigament: number; holeHoleLigament: number;
  outerHoleLigament: number; pressureMin: number; pressureMax: number; stackThickness: number;
}
export interface Contact {
  disc: 0 | 1; pin: number; point: Point; normal: Point; force: number;
  pressureAngle: number; lever: number; slidingSpeed: number;
  hertzPressure: number | null; hertzHalfWidth: number | null;
  equivalentRadius: number | null; curvature: number;
}
export interface DiscState {
  phase: number; center: Point; rotation: number; localHolePhase: number;
  ringContacts: Contact[]; outputContacts: Contact[];
  bearingReaction: Point; bearingLoad: number; ringTorque: number; outputTorque: number;
}
export interface Losses { ring: number; output: number; bearing: number; seal: number; churning: number; total: number }
export interface Snapshot {
  backlash: BacklashState;
  theta: number; outputAngle: number; outputRpm: number; inputOmega: number; outputOmega: number;
  discs: [DiscState, DiscState]; contacts: Contact[]; outputContacts: Contact[]; losses: Losses;
  outputPower: number; inputPower: number; inputTorque: number | null; efficiency: number | null;
  maxForce: number; maxHertzPressure: number | null; pressureMin: number; pressureMax: number;
  torqueResidual: number;
}
export interface ProfileSample { parameter: number; point: Point; curvature: number; pressureAngle: number; radius: number }
export interface SweepPoint { x: number; efficiency: number | null; loss: number }
export interface Analysis {
  backlash: BacklashSummary;
  geometry: GeometryMetrics; issues: ValidationIssue[]; cycle: Snapshot[]; profile: ProfileSample[];
  meanEfficiency: number | null; meanLosses: Losses; meanInputTorque: number | null;
  peakForce: number; peakHertzPressure: number | null; peakBearingLoad: number;
  loadedPressureMin: number | null; loadedPressureMax: number | null; ripplePercent: number;
  meshFrequency: number; orbitForcePerDisc: number; rockingCouple: number;
  efficiencyVsLoad: SweepPoint[]; efficiencyVsSpeed: SweepPoint[];
  repeatInputRevolutions: number; averagingSamples: number;
}
export const TAU = 2 * Math.PI;
const DEG = 180 / Math.PI;
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const norm = (a: Point): number => Math.hypot(a.x, a.y);
export const rotate = (a: Point, t: number): Point => ({ x: a.x * Math.cos(t) - a.y * Math.sin(t), y: a.x * Math.sin(t) + a.y * Math.cos(t) });
const unit = (t: number): Point => ({ x: Math.cos(t), y: Math.sin(t) });
const J = (a: Point): Point => ({ x: -a.y, y: a.x });
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Analytic parallel curve, including exact first/second derivatives. */
export function profileGeometry(p: Params, t: number): ProfileGeometry {
  const u = unit(t), v = unit(p.N * t);
  const base = sub(scale(u, p.R), scale(v, p.e));
  const a = sub(scale(u, p.R), scale(v, p.N * p.e));
  const ap = J(sub(scale(u, p.R), scale(v, p.N ** 2 * p.e)));
  const app = sub(scale(v, p.N ** 3 * p.e), scale(u, p.R));
  const s = norm(a);
  const sp = dot(a, ap) / s;
  const spp = (dot(ap, ap) + dot(a, app)) / s - dot(a, ap) ** 2 / s ** 3;
  const normal = scale(a, 1 / s);
  const np = sub(scale(ap, 1 / s), scale(a, sp / s ** 2));
  const npp = add(sub(scale(app, 1 / s), scale(ap, 2 * sp / s ** 2)), scale(a, 2 * sp ** 2 / s ** 3 - spp / s ** 2));
  const offset = p.rollerRadius + p.profileClearance;
  const point = sub(base, scale(normal, offset));
  const bp = J(a), bpp = J(ap);
  const first = sub(bp, scale(np, offset));
  const second = sub(bpp, scale(npp, offset));
  const speed = norm(first);
  const curvature = cross(first, second) / speed ** 3;
  const baseCurvature = cross(bp, bpp) / s ** 3;
  const pressureAngle = Math.acos(clamp(Math.abs(dot(J(point), normal)) / norm(point), 0, 1)) * DEG;
  return { point, normal, tangent: scale(first, 1 / speed), first, second, curvature,
    radiusOfCurvature: Math.abs(curvature) < 1e-14 ? null : 1 / curvature,
    baseCurvature, offsetFactor: 1 - offset * baseCurvature, pressureAngle };
}
export function profilePoint(p: Params, t: number): Point { return profileGeometry(p, t).point; }
/** No duplicate terminal vertex. CAD exporters must explicitly close the wire. */
export function sampleProfile(p: Params, count = 2048): Point[] {
  if (!Number.isInteger(count) || count < 16 || count > 1000000) throw new Error('Profile sample count must be an integer from 16 to 1,000,000.');
  return Array.from({ length: count }, (_, i) => profilePoint(p, TAU * i / count));
}

/** Exact stationary points of base curvature as a function of cos(Zt). */
export function baseCurvatureExtrema(p: Params): { min: number; max: number } {
  if (p.e === 0) return { min: 1 / p.R, max: 1 / p.R };
  const A = p.R ** 2 + p.N ** 3 * p.e ** 2;
  const B = p.R * p.N * p.e * (p.N + 1);
  const C = p.R ** 2 + p.N ** 2 * p.e ** 2;
  const D = 2 * p.R * p.N * p.e;
  const candidate = 3 * A / B - 2 * C / D;
  const points = [-1, 1];
  if (candidate > -1 && candidate < 1) points.push(candidate);
  const values = points.map(x => ((p.R - p.N * p.e) * (p.R - p.N ** 2 * p.e) + B * (1 - x))
    / ((p.R - p.N * p.e) ** 2 + D * (1 - x)) ** 1.5);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/**
 * Analytic-curvature limits remain available even when the entered offset profile
 * is invalid. Bisection includes the endpoint-curvature branch at small e, rather
 * than assuming that the interior curvature maximum exists for every geometry.
 * No housing, hole, material or manufacturing limit is included in these values.
 */
export function profileLimits(p: Params): ProfileLimits | null {
  if (![p.N, p.R, p.rollerRadius, p.profileClearance, p.e].every(Number.isFinite)
    || !Number.isInteger(p.N) || p.N < 2 || p.R <= 0 || p.rollerRadius <= 0
    || p.profileClearance < 0 || p.e < 0) return null;
  const singularityE = p.R / p.N, offset = p.rollerRadius + p.profileClearance;
  const requiredOffsetFactor = 0.05;
  const factor = (e: number) => 1 - offset * baseCurvatureExtrema({ ...p, e }).max;
  const boundary = (target: number): number => {
    if (factor(0) <= target) return 0;
    let low = 0, high = singularityE * (1 - 1e-12);
    // At sub-machine-scale roller offsets, the generating-curve limit controls.
    if (factor(high) > target) return singularityE;
    for (let i = 0; i < 64; i++) {
      const mid = (low + high) / 2;
      if (factor(mid) > target) low = mid; else high = mid;
    }
    return high;
  };
  const current = p.e < singularityE ? baseCurvatureExtrema(p).max : null;
  return { singularityE, undercutE: boundary(0), marginE: boundary(requiredOffsetFactor),
    requiredOffsetFactor,
    currentOffsetFactor: current === null ? null : 1 - offset * current,
    minConvexRadius: current === null ? null : 1 / current - offset,
    maxNormalRelief: current === null ? null : 1 / current - p.rollerRadius };
}

/** Refine a bracketed local minimum without rounding an intermediate value. */
function refineMinimum(fn: (parameter: number) => number, low: number, high: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let left = high - ratio * (high - low), right = low + ratio * (high - low);
  let fLeft = fn(left), fRight = fn(right);
  for (let iteration = 0; iteration < 64; iteration++) {
    if (fLeft < fRight) {
      high = right; right = left; fRight = fLeft;
      left = high - ratio * (high - low); fLeft = fn(left);
    } else {
      low = left; left = right; fLeft = fRight;
      right = low + ratio * (high - low); fRight = fn(right);
    }
  }
  return Math.min(fLeft, fRight, fn(low), fn(high));
}

/** Simpson integration on one repeated tooth; length/area/mass are numerical. */
export function geometry(p: Params): GeometryMetrics {
  const Z = p.N - 1, count = 1024, dt = TAU / Z / count;
  let areaIntegral = 0, perimeterIntegral = 0, polarIntegral = 0;
  let minRadius = Infinity, maxRadius = 0, pressureMin = 90, pressureMax = 0;
  const pressureSamples: number[] = [];
  const baseExtrema = baseCurvatureExtrema(p), offset = p.rollerRadius + p.profileClearance;
  let maxAbsCurvature = Math.max(...[baseExtrema.min, baseExtrema.max].map(k => Math.abs(k / (1 - offset * k))));
  const minOffsetFactor = 1 - offset * baseExtrema.max;
  for (let i = 0; i <= count; i++) {
    const g = profileGeometry(p, i * dt), weight = i === 0 || i === count ? 1 : (i % 2 ? 4 : 2);
    const r = norm(g.point), wedge = cross(g.point, g.first);
    areaIntegral += weight * wedge / 2;
    perimeterIntegral += weight * norm(g.first);
    polarIntegral += weight * r * r * wedge / 4;
    minRadius = Math.min(minRadius, r); maxRadius = Math.max(maxRadius, r);
    pressureMin = Math.min(pressureMin, g.pressureAngle); pressureMax = Math.max(pressureMax, g.pressureAngle);
    pressureSamples.push(g.pressureAngle);
    maxAbsCurvature = Math.max(maxAbsCurvature, Math.abs(g.curvature));
  }
  // A coarse grid alone can change the third displayed decimal near the minimum.
  // Refine every strict local-minimum bracket, rather than assume its location
  // or fit the source paper's unresolved numerical pressure-angle benchmark.
  for (let i = 1; i < count; i++) {
    if (pressureSamples[i] <= pressureSamples[i - 1] && pressureSamples[i] <= pressureSamples[i + 1]
      && (pressureSamples[i] < pressureSamples[i - 1] || pressureSamples[i] < pressureSamples[i + 1])) {
      pressureMin = Math.min(pressureMin, refineMinimum(t => profileGeometry(p, t).pressureAngle, (i - 1) * dt, (i + 1) * dt));
    }
  }
  const grossArea = areaIntegral * dt / 3 * Z, perimeter = perimeterIntegral * dt / 3 * Z;
  const hole = p.outputPinRadius + p.e + p.outputClearance;
  const area = grossArea - Math.PI * p.boreRadius ** 2 - p.outputCount * Math.PI * hole ** 2;
  const volume = area * p.discThickness, massPerDisc = volume * p.density * 1e-9;
  const areaPolar = polarIntegral * dt / 3 * Z - Math.PI * p.boreRadius ** 4 / 2
    - p.outputCount * Math.PI * hole ** 2 * (hole ** 2 / 2 + p.outputPitchRadius ** 2);
  // mm^4 * mm * kg/m^3 * (m/mm)^5 -> kg m^2.
  const polarInertia = areaPolar * p.discThickness * p.density * 1e-15;
  let outerHoleLigament = Infinity;
  // Both indexed hole patterns must fit. Segment-distance screening is a
  // numerical geometric check; it is not a certified manufacturing tolerance.
  const outline = sampleProfile(p, Math.max(2048, Z * 96));
  for (const phase of [0, Math.PI / Z]) for (let h = 0; h < p.outputCount; h++) {
    const c = scale(unit(TAU * h / p.outputCount + phase), p.outputPitchRadius);
    let nearest = Infinity;
    for (let j = 0; j < outline.length; j++) {
      const a = outline[j], d = sub(outline[(j + 1) % outline.length], a);
      const f = clamp(dot(sub(c, a), d) / dot(d, d), 0, 1);
      nearest = Math.min(nearest, norm(sub(c, add(a, scale(d, f)))));
    }
    if (!insidePolygon(c, outline)) nearest = -nearest;
    outerHoleLigament = Math.min(outerHoleLigament, nearest - hole);
  }
  const boreLigament = minRadius - p.boreRadius;
  const holeBoreLigament = p.outputPitchRadius - hole - p.boreRadius;
  const holeHoleLigament = 2 * p.outputPitchRadius * Math.sin(Math.PI / p.outputCount) - 2 * hole;
  return { lobes: Z, ratio: -Z, shortening: p.e * p.N / p.R, outputHoleRadius: hole,
    minRadius, maxRadius, outerDiameter: 2 * maxRadius, ringOuterDiameter: 2 * (p.R + p.rollerRadius),
    area, grossArea, perimeter, volume, massPerDisc, polarInertia,
    minCurvatureRadius: maxAbsCurvature > 0 ? 1 / maxAbsCurvature : null, minOffsetFactor,
    minLigament: Math.min(boreLigament, holeBoreLigament, holeHoleLigament, outerHoleLigament),
    boreLigament, holeBoreLigament, holeHoleLigament, outerHoleLigament, pressureMin, pressureMax,
    stackThickness: 2 * p.discThickness + p.discGap };
}
function insidePolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function basicValidation(p: Params): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, message: string) => issues.push({ severity: 'error', code, message });
  for (const key of Object.keys(DEFAULT_PARAMS) as (keyof Params)[]) if (!Number.isFinite(p[key])) error('finite-' + key, `${key} must be present and a finite number.`);
  if (issues.length) return issues;
  if (!Number.isInteger(p.N) || p.N < 4 || p.N > 240) error('pin-count', 'Use an integer ring-pin count from 4 to 240 (lobes = pins − 1).');
  if (!Number.isInteger(p.outputCount) || p.outputCount < 3 || p.outputCount > 32) error('output-count', 'Use an integer output-pin count from 3 to 32.');
  for (const key of ['R', 'rollerRadius', 'e', 'discThickness', 'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'youngDisc', 'youngPin', 'density', 'bearingRadius'] as const)
    if (p[key] <= 0) error('positive-' + key, `${key} must be greater than zero.`);
  for (const key of ['R', 'rollerRadius', 'e', 'discThickness', 'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'bearingRadius'] as const)
    if (p[key] < 0.000001 || p[key] > 1000000) error('dimension-range-' + key, `${key} must be from 0.000001 to 1,000,000 mm for stable numerical evaluation.`);
  for (const key of ['discGap', 'profileClearance', 'outputClearance', 'outputTorque', 'frictionRing', 'frictionOutput', 'bearingFriction', 'sealTorque', 'churningCoeff'] as const)
    if (p[key] < 0) error('nonnegative-' + key, `${key} cannot be negative.`);
  for (const key of ['discGap', 'profileClearance', 'outputClearance'] as const)
    if (p[key] > 1000000) error('dimension-range-' + key, `${key} exceeds the numerical dimension limit of 1,000,000 mm.`);
  for (const key of ['youngDisc', 'youngPin'] as const) if (p[key] < 0.001 || p[key] > 1e9) error('modulus-range', 'Elastic moduli must be from 0.001 to 1,000,000,000 MPa.');
  if (p.density > 1e6) error('density-range', 'Density exceeds the supported range of 1,000,000 kg/m³.');
  if (p.outputTorque > 1e9 || p.sealTorque > 1e9 || p.churningCoeff > 1e6) error('load-range', 'Torque or churning coefficient exceeds the supported numerical range.');
  for (const key of ['frictionRing', 'frictionOutput', 'bearingFriction'] as const) if (p[key] > 2) error('friction-range', 'Effective friction coefficients must be between 0 and 2.');
  for (const key of ['poissonDisc', 'poissonPin'] as const) if (p[key] <= -1 || p[key] >= 0.5) error('poisson', 'Poisson ratios must lie strictly between −1 and 0.5.');
  if (p.phaseLoadShare < 0 || p.phaseLoadShare > 1) error('load-share', 'Disc A load share must lie between 0 and 1.');
  if (Math.abs(p.rpm) > 100000) error('speed-range', 'Input speed exceeds the supported screening range of ±100,000 rpm.');
  if (p.e * p.N / p.R >= 1 - 1e-9) error('shortening', 'Require e × N / R < 1 − 10⁻⁹: the generating curve becomes singular at unity; a numerical margin is required.');
  if (2 * p.rollerRadius >= 2 * p.R * Math.sin(Math.PI / p.N)) error('ring-overlap', 'Adjacent ring rollers touch or overlap. Reduce roller radius or increase pitch radius.');
  if (!issues.some(i => i.severity === 'error')) {
    const limits = profileLimits(p);
    if (limits && limits.currentOffsetFactor !== null) {
      const limit = limits.undercutE.toPrecision(7);
      if (limits.currentOffsetFactor <= 0 || p.e >= limits.undercutE) {
        error('offset-cusp', `The roller offset folds the disc profile (cusp/undercut). For these ring dimensions and profile relief, eccentricity must stay below ${limit} mm; entered ${p.e} mm. Offset factor = ${limits.currentOffsetFactor.toPrecision(4)}; it must be positive. Reduce eccentricity, roller diameter or relief, or increase the ring pitch diameter.`);
      } else if (limits.currentOffsetFactor < limits.requiredOffsetFactor) {
        issues.push({ severity: 'warning', code: 'near-cusp', message: `The profile is close to undercut: only ${(100 * limits.currentOffsetFactor).toFixed(2)}% offset-factor margin remains. A 5% geometric margin requires e ≤ ${limits.marginE.toPrecision(7)} mm. The current minimum convex radius is ${limits.minConvexRadius!.toPrecision(4)} mm. This is a geometry warning, not a strength or printability rating.` });
      }
    }
  }
  return issues;
}
export function validate(p: Params, g?: GeometryMetrics): ValidationIssue[] {
  const issues = basicValidation(p);
  if (issues.some(i => i.severity === 'error')) return issues;
  const m = g ?? geometry(p);
  if (Object.values(m).some(v => typeof v === 'number' && !Number.isFinite(v))) {
    issues.push({ severity: 'error', code: 'nonfinite-geometry', message: 'Derived geometry is not finite. Move dimensions away from numerical/singular limits.' });
    return issues;
  }
  if (m.minOffsetFactor <= 0) issues.push({ severity: 'error', code: 'offset-cusp', message: 'The roller offset creates a cusp/undercut (1 − r_eff κ_base ≤ 0). Reduce roller diameter or eccentricity.' });
  if (m.minLigament <= 0 || m.area <= 0) issues.push({ severity: 'error', code: 'hole-breakthrough', message: 'The bore/output holes overlap each other or break through the cycloidal profile on at least one disc.' });
  if (m.minLigament > 0 && m.minLigament < p.discThickness / 3) issues.push({ severity: 'warning', code: 'thin-ligament', message: 'A remaining in-plane ligament is thinner than one third of disc thickness. This is a screening flag, not a strength criterion.' });
  if (p.profileClearance > 0 || p.outputClearance > 0) issues.push({ severity: 'warning', code: 'nominal-contact', message: 'Clearance changes manufactured geometry and the separate linearized backlash estimate. Forces, Hertz stresses and efficiency still use nominal all-contacts geometry; loaded clearance take-up and elastic load redistribution are not solved.' });
  if (Math.abs(p.phaseLoadShare - 0.5) > 0.001) issues.push({ severity: 'warning', code: 'unequal-load', message: 'Unequal disc load share is imposed by the user; this model does not predict the share from bearing/shaft compliance.' });
  if (p.rpm === 0) issues.push({ severity: 'warning', code: 'stationary', message: 'At zero speed power efficiency and operating input torque are undefined; static contact-force estimates remain available.' });
  if (p.outputTorque === 0) issues.push({ severity: 'warning', code: 'no-load', message: 'At zero output load mesh-force losses vanish in this model. Preload, drag and bearing no-load losses need additional measurements.' });
  return issues;
}

/** Signed local surface curvature: convex positive, concave negative. */
export function hertzLineContact(force: number, radius: number, length: number, effectiveModulus: number): { pressure: number | null; halfWidth: number | null } {
  if (!(radius > 0) || !Number.isFinite(radius) || !(length > 0) || !(effectiveModulus > 0)) return { pressure: null, halfWidth: null };
  if (force <= 0) return { pressure: 0, halfWidth: 0 };
  return { pressure: Math.sqrt(force * effectiveModulus / (Math.PI * length * radius)), halfWidth: Math.sqrt(4 * force * radius / (Math.PI * length * effectiveModulus)) };
}
function emptyLosses(): Losses { return { ring: 0, output: 0, bearing: 0, seal: 0, churning: 0, total: 0 }; }
/**
 * Torque-only equal-normal-stiffness sharing: F_i=T*l_i/sum(l_i^2).
 * Forces are NOT a full clearance/deformation/friction equilibrium solution.
 * Pins are fixed against spin: mu values are effective Coulomb coefficients.
 */
export function evaluate(p: Params, theta: number): Snapshot {
  const Z = p.N - 1, omega = p.rpm * TAU / 60, outOmega = -omega / Z;
  const direction = p.rpm < 0 ? -1 : 1;
  const outAngle = -theta / Z;
  const E = 1 / ((1 - p.poissonDisc ** 2) / p.youngDisc + (1 - p.poissonPin ** 2) / p.youngPin);
  // Force model always uses nominal geometry, consistently with its stated assumptions.
  const nominal = (p.profileClearance || p.outputClearance) ? { ...p, profileClearance: 0, outputClearance: 0 } : p;
  const losses = emptyLosses();
  const discs = ([0, 1] as const).map(disc => {
    const phase = disc * Math.PI, angle = theta + phase, rotation = -angle / Z;
    const center = scale(unit(angle), p.e), localHolePhase = phase / Z;
    const torque = p.outputTorque * (disc === 0 ? p.phaseLoadShare : 1 - p.phaseLoadShare);
    const ringContacts: Contact[] = Array.from({ length: p.N }, (_, pin) => {
      const beta = TAU * pin / p.N, t = beta - rotation;
      const g = profileGeometry(nominal, t);
      const relative = rotate(g.point, rotation), normal = rotate(g.normal, rotation);
      const point = add(center, relative);
      const lever = cross(relative, normal) * direction;
      const velocity = add(scale(J(center), omega), scale(J(relative), outOmega));
      const slidingSpeed = Math.abs(dot(velocity, J(normal))) * 0.001;
      const combined = 1 / p.rollerRadius + g.curvature;
      return { disc, pin, point, normal, force: 0, pressureAngle: g.pressureAngle, lever,
        slidingSpeed, hertzPressure: null, hertzHalfWidth: null,
        equivalentRadius: combined > 1e-12 ? 1 / combined : null, curvature: g.curvature };
    });
    const denominator = ringContacts.reduce((s, c) => s + Math.max(0, c.lever) ** 2, 0);
    let ringForce = { x: 0, y: 0 }, outputForce = { x: 0, y: 0 };
    for (const c of ringContacts) {
      c.force = denominator > 1e-16 ? torque * 1000 * Math.max(0, c.lever) / denominator : 0;
      const h = hertzLineContact(c.force, c.equivalentRadius ?? -1, p.discThickness, E);
      c.hertzPressure = h.pressure; c.hertzHalfWidth = h.halfWidth;
      ringForce = sub(ringForce, scale(c.normal, c.force));
      losses.ring += p.frictionRing * c.force * c.slidingSpeed;
    }
    const outputNormal = scale(unit(angle), -1);
    const outputContacts: Contact[] = Array.from({ length: p.outputCount }, (_, pin) => {
      const a = scale(unit(outAngle + TAU * pin / p.outputCount), p.outputPitchRadius);
      const holeCenter = add(center, a);
      const holeRadius = p.outputPinRadius + p.e;
      const point = add(holeCenter, scale(outputNormal, holeRadius));
      const lever = cross(a, outputNormal) * direction;
      const equivalentRadius = 1 / (1 / p.outputPinRadius - 1 / holeRadius);
      const pressureAngle = Math.acos(clamp(Math.abs(lever) / p.outputPitchRadius, 0, 1)) * DEG;
      return { disc, pin, point, normal: outputNormal, force: 0, pressureAngle, lever,
        slidingSpeed: Math.abs(omega - outOmega) * p.e * 0.001, hertzPressure: null, hertzHalfWidth: null,
        equivalentRadius, curvature: -1 / holeRadius };
    });
    const outDenominator = outputContacts.reduce((s, c) => s + Math.max(0, c.lever) ** 2, 0);
    for (const c of outputContacts) {
      c.force = outDenominator > 1e-16 ? torque * 1000 * Math.max(0, c.lever) / outDenominator : 0;
      const h = hertzLineContact(c.force, c.equivalentRadius ?? -1, p.discThickness, E);
      c.hertzPressure = h.pressure; c.hertzHalfWidth = h.halfWidth;
      outputForce = add(outputForce, scale(c.normal, c.force));
      losses.output += p.frictionOutput * c.force * c.slidingSpeed;
    }
    const bearingReaction = scale(add(ringForce, outputForce), -1), bearingLoad = norm(bearingReaction);
    losses.bearing += p.bearingFriction * bearingLoad * p.bearingRadius * 0.001 * Math.abs(omega - outOmega);
    return { phase, center, rotation, localHolePhase, ringContacts, outputContacts, bearingReaction, bearingLoad,
      ringTorque: ringContacts.reduce((s, c) => s + c.force * c.lever / 1000, 0),
      outputTorque: outputContacts.reduce((s, c) => s + c.force * c.lever / 1000, 0) };
  }) as [DiscState, DiscState];
  losses.seal = p.sealTorque * Math.abs(omega);
  // Empirical P_churning = C |omega|^3; C unit W/(rad/s)^3, not universal lubricant law.
  losses.churning = p.churningCoeff * Math.abs(omega) ** 3;
  losses.total = losses.ring + losses.output + losses.bearing + losses.seal + losses.churning;
  const outputPower = p.outputTorque * Math.abs(outOmega), inputPower = outputPower + losses.total;
  const contacts = discs.flatMap(d => d.ringContacts), outputContacts = discs.flatMap(d => d.outputContacts);
  const loaded = contacts.filter(c => c.force > 1e-8);
  const finiteHertz = [...contacts, ...outputContacts].map(c => c.hertzPressure).filter((x): x is number => x !== null);
  const allHertzValid = [...contacts, ...outputContacts].every(c => c.force <= 1e-8 || c.hertzPressure !== null);
  return { backlash: calculateBacklash(p, discs), theta, outputAngle: outAngle, outputRpm: -p.rpm / Z, inputOmega: omega, outputOmega: outOmega,
    discs, contacts, outputContacts, losses, outputPower, inputPower,
    inputTorque: omega === 0 ? null : inputPower / Math.abs(omega),
    efficiency: omega === 0 || inputPower <= 0 ? null : outputPower / inputPower,
    maxForce: Math.max(0, ...contacts.map(c => c.force), ...outputContacts.map(c => c.force)),
    maxHertzPressure: allHertzValid && finiteHertz.length ? Math.max(...finiteHertz) : null,
    pressureMin: loaded.length ? Math.min(...loaded.map(c => c.pressureAngle)) : 90,
    pressureMax: loaded.length ? Math.max(...loaded.map(c => c.pressureAngle)) : 90,
    torqueResidual: Math.max(...discs.map((d, i) => Math.abs(d.ringTorque - p.outputTorque * (i === 0 ? p.phaseLoadShare : 1 - p.phaseLoadShare))),
      ...discs.map((d, i) => Math.abs(d.outputTorque - p.outputTorque * (i === 0 ? p.phaseLoadShare : 1 - p.phaseLoadShare)))) };
}
function gcd(a: number, b: number): number { while (b) { const c = b; b = a % b; a = c; } return a; }
/** 0..2pi input sweep: mean values converge numerically, not exact integration. */
export function analyze(p: Params, samples = 120): Analysis {
  const basic = basicValidation(p);
  if (basic.some(i => i.severity === 'error')) throw new Error(basic.map(i => i.message).join(' '));
  if (!Number.isInteger(samples) || samples < 12 || samples > 4096) throw new Error('Cycle samples must be an integer from 12 to 4096.');
  const g = geometry(p), issues = validate(p, g);
  if (issues.some(i => i.severity === 'error')) throw new Error(issues.filter(i => i.severity === 'error').map(i => i.message).join(' '));
  // Include the actual 360-degree state for a complete plotted interval. Do not
  // copy the zero-degree state: the output carrier need not repeat in one turn.
  const cycle = Array.from({ length: samples + 1 }, (_, i) => evaluate(p, TAU * i / samples));
  // Ring shape repeats after one input turn, but the output-pin carrier can
  // require Z/gcd(Z,M) turns. Use this sufficient complete-assembly period for
  // mean losses and global extrema; retain one input turn for the GUI graph.
  const repeatInputRevolutions = g.lobes / gcd(g.lobes, p.outputCount);
  const averagingSamples = Math.max(samples, Math.min(8192, Math.max(360, repeatInputRevolutions * samples)));
  const meanLosses = emptyLosses(), outputPower = cycle[0].outputPower;
  const backlash: BacklashSummary = { minDegrees: Infinity, maxDegrees: 0, meanDegrees: 0,
    ringOnlyMaxDegrees: 0, outputOnlyMaxDegrees: 0,
    approximationWarning: p.profileClearance > 0 && g.minOffsetFactor < .05 };
  const includeBacklash = (b: BacklashState, meanWeight: number) => {
    if (b.outputDegrees === null || b.ringOnlyDegrees === null || b.outputOnlyDegrees === null) {
      backlash.minDegrees = backlash.maxDegrees = backlash.meanDegrees = null;
      backlash.ringOnlyMaxDegrees = backlash.outputOnlyMaxDegrees = null;
      backlash.approximationWarning = true;
      return;
    }
    if (backlash.minDegrees !== null) backlash.minDegrees = Math.min(backlash.minDegrees, b.outputDegrees);
    if (backlash.maxDegrees !== null) backlash.maxDegrees = Math.max(backlash.maxDegrees, b.outputDegrees);
    if (backlash.meanDegrees !== null) backlash.meanDegrees += b.outputDegrees * meanWeight;
    if (backlash.ringOnlyMaxDegrees !== null) backlash.ringOnlyMaxDegrees = Math.max(backlash.ringOnlyMaxDegrees, b.ringOnlyDegrees);
    if (backlash.outputOnlyMaxDegrees !== null) backlash.outputOnlyMaxDegrees = Math.max(backlash.outputOnlyMaxDegrees, b.outputOnlyDegrees);
    backlash.approximationWarning ||= b.approximationWarning;
  };
  // Extrema include the displayed grid too, which need not coincide with the assembly-repeat grid.
  for (const state of cycle) includeBacklash(state.backlash, 0);
  let peakForce = 0, peakHertzPressure: number | null = 0, peakBearingLoad = 0, minTorque = Infinity, maxTorque = 0;
  let loadedPressureMin: number | null = null, loadedPressureMax: number | null = null;
  // Stream the complete repeat so large tooth counts cannot retain millions
  // of contact objects. The only retained detailed states are the GUI sweep.
  for (let i = 0; i < averagingSamples; i++) {
    const state = evaluate(p, TAU * repeatInputRevolutions * i / averagingSamples);
    includeBacklash(state.backlash, 1 / averagingSamples);
    for (const key of Object.keys(meanLosses) as (keyof Losses)[]) meanLosses[key] += state.losses[key] / averagingSamples;
    peakForce = Math.max(peakForce, state.maxForce);
    peakHertzPressure = state.maxHertzPressure === null || peakHertzPressure === null ? null : Math.max(peakHertzPressure, state.maxHertzPressure);
    peakBearingLoad = Math.max(peakBearingLoad, ...state.discs.map(d => d.bearingLoad));
    minTorque = Math.min(minTorque, state.inputTorque ?? 0); maxTorque = Math.max(maxTorque, state.inputTorque ?? 0);
    for (const c of state.contacts) if (c.force > 1e-8) {
      loadedPressureMin = Math.min(loadedPressureMin ?? 90, c.pressureAngle);
      loadedPressureMax = Math.max(loadedPressureMax ?? 0, c.pressureAngle);
    }
  }
  const inputPower = outputPower + meanLosses.total;
  const meanEfficiency = p.rpm === 0 || inputPower <= 0 ? null : outputPower / inputPower;
  const meanInputTorque = p.rpm === 0 ? null : inputPower / Math.abs(cycle[0].inputOmega);
  const ripplePercent = meanInputTorque ? (maxTorque - minTorque) / meanInputTorque * 100 : 0;
  const profile = Array.from({ length: 361 }, (_, i) => {
    const parameter = i / 360 * TAU / g.lobes, pg = profileGeometry(p, parameter);
    return { parameter, point: pg.point, curvature: pg.curvature, pressureAngle: pg.pressureAngle, radius: norm(pg.point) };
  });
  // Linear normal-force sharing makes load-dependent loss proportional to
  // torque*speed. Preserve the full-period mean while sweeping either axis.
  let lossPerTorqueRpm: number;
  if (p.outputTorque > 0 && p.rpm !== 0) lossPerTorqueRpm = (meanLosses.ring + meanLosses.output + meanLosses.bearing) / (p.outputTorque * Math.abs(p.rpm));
  else {
    let total = 0;
    const reference = { ...p, rpm: 1, outputTorque: 1 };
    for (let i = 0; i < averagingSamples; i++) {
      const s = evaluate(reference, TAU * repeatInputRevolutions * i / averagingSamples);
      total += s.losses.ring + s.losses.output + s.losses.bearing;
    }
    lossPerTorqueRpm = total / averagingSamples;
  }
  const sweep = (key: 'outputTorque' | 'rpm', values: number[]): SweepPoint[] => values.map(x => {
    const load = key === 'outputTorque' ? x : p.outputTorque, speed = key === 'rpm' ? x : Math.abs(p.rpm);
    const w = Math.abs(speed) * TAU / 60;
    const loss = lossPerTorqueRpm * load * Math.abs(speed) + p.sealTorque * w + p.churningCoeff * w ** 3;
    const power = load * w / g.lobes;
    return { x, efficiency: speed === 0 || power + loss <= 0 ? null : power / (power + loss), loss };
  });
  const maxLoad = Math.max(1, p.outputTorque * 1.5), maxSpeed = Math.max(100, Math.abs(p.rpm) * 1.5);
  // Resolve the low-load transition without inventing a discontinuous straight
  // jump from zero to the first coarse load point. Also retain the exact current
  // operating point. Undefined zero-speed/zero-input-power efficiencies stay null.
  const sweepValues = (max: number, operating: number) => [...new Set([
    ...Array.from({ length: 61 }, (_, i) => max * (i / 60) ** 2), operating,
  ])].sort((a, b) => a - b);
  const omega = cycle[0].inputOmega;
  const orbitForcePerDisc = g.massPerDisc * p.e * 0.001 * omega ** 2;
  if (orbitForcePerDisc > 0.1 * peakBearingLoad && orbitForcePerDisc > 1e-6) issues.push({ severity: 'warning', code: 'inertia-significant', message: 'Per-disc centrifugal force exceeds 10% of the nominal static bearing load. Inertia is reported separately and is omitted from contact loads and bearing-loss estimates.' });
  if (cycle.some(s => [...s.contacts, ...s.outputContacts].some(c => c.force > 0 && c.hertzHalfWidth !== null && c.equivalentRadius !== null && c.hertzHalfWidth > 0.1 * Math.min(p.discThickness, c.equivalentRadius)))) issues.push({ severity: 'warning', code: 'hertz-width', message: 'A Hertz contact half-width exceeds 10% of contact length or equivalent radius. The small-contact, elastic line-contact approximation needs review.' });
  if (backlash.approximationWarning) issues.push({ severity: 'warning', code: 'backlash-linearization', message: 'The backlash result uses first-order gap geometry. Clearance exceeds 5% of eccentricity, a predicted one-sided motion exceeds 0.01 rad, or relieved geometry is near a cusp. These are heuristic approximation flags, not accuracy limits; confirm with nonlinear contact analysis and measurement.' });
  return { backlash, geometry: g, issues, cycle, profile, meanEfficiency, meanLosses, meanInputTorque,
    peakForce, peakHertzPressure, peakBearingLoad,
    loadedPressureMin, loadedPressureMax,
    ripplePercent,
    // Relative lobe-passing frequency: Z*|omega_disc-omega_ecc|/(2pi)=N*f_input.
    meshFrequency: p.N * Math.abs(p.rpm) / 60,
    orbitForcePerDisc,
    // Equal opposite centrifugal forces cancel, but axial separation leaves a couple.
    rockingCouple: orbitForcePerDisc * (p.discThickness + p.discGap) * 0.001,
    efficiencyVsLoad: sweep('outputTorque', sweepValues(maxLoad, p.outputTorque)),
    efficiencyVsSpeed: sweep('rpm', sweepValues(maxSpeed, Math.abs(p.rpm))),
    repeatInputRevolutions, averagingSamples,
  };
}
