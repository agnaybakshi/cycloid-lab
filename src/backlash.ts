import type { DiscState, Params } from './model';

/** Angles in radians. This is a linearized rigid-clearance model, not loaded lost motion. */
export interface AngularInterval { lower: number; upper: number }
export interface DiscBacklashIntervals {
  ring: AngularInterval; output: AngularInterval; path: AngularInterval;
}
export interface BacklashState {
  method: 'linearized-clearance';
  /** Full stop-to-stop output angle, NOT a +/- amplitude or an input angle. */
  outputDegrees: number | null;
  ringOnlyDegrees: number | null; outputOnlyDegrees: number | null;
  lowerDegrees: number | null; upperDegrees: number | null;
  /** Independent disc-rotation and relative carrier/disc intervals, in radians. */
  perDisc: [DiscBacklashIntervals, DiscBacklashIntervals] | null;
  /** Heuristic small-motion screen only; not a bound on approximation error. */
  approximationWarning: boolean;
}
export interface BacklashSummary {
  minDegrees: number | null; maxDegrees: number | null; meanDegrees: number | null;
  ringOnlyMaxDegrees: number | null; outputOnlyMaxDegrees: number | null;
  approximationWarning: boolean;
}
const DEG = 180 / Math.PI;

/** Intersect every unilateral gap c - lever * angle >= 0. */
function contactInterval(clearance: number, levers: number[]): AngularInterval | null {
  if (!Number.isFinite(clearance) || clearance < 0 || !levers.length || !levers.every(Number.isFinite)) return null;
  const positive = Math.max(...levers), negative = -Math.min(...levers);
  // Do not report zero backlash for a contact family that cannot constrain both directions.
  if (!(positive > 0) || !(negative > 0)) return null;
  return { lower: clearance === 0 ? 0 : -clearance / negative, upper: clearance / positive };
}
const addIntervals = (a: AngularInterval, b: AngularInterval): AngularInterval => ({
  lower: a.lower + b.lower, upper: a.upper + b.upper,
});
function intersect(intervals: AngularInterval[]): AngularInterval {
  return { lower: Math.max(...intervals.map(i => i.lower)), upper: Math.min(...intervals.map(i => i.upper)) };
}
const widthDegrees = (i: AngularInterval) => (i.upper - i.lower) * DEG;

/**
 * Input cam and ideal eccentric bearing centres held fixed; both discs remain present.
 * Ring: c_r - cross(q,n) * delta_disc >= 0.
 * Output: c_o - cross(a,-unit(E)) * (delta_output - delta_disc) >= 0.
 * Each disc path is the sum of its two intervals. The common carrier must satisfy BOTH paths.
 * c_o is EXTRA radial clearance, after subtracting the mandatory eccentric motion allowance e.
 * All potential contacts are included, regardless of modeled force or imposed torque split.
 * Derivation and independent checks: docs/backlash-research.md and src/backlash.test.ts.
 */
export function calculateBacklash(p: Params, discs: [DiscState, DiscState]): BacklashState {
  const invalid: BacklashState = { method: 'linearized-clearance', outputDegrees: null,
    ringOnlyDegrees: null, outputOnlyDegrees: null, lowerDegrees: null, upperDegrees: null,
    perDisc: null, approximationWarning: true };
  // Stored force levers reverse with motor rpm; geometric angular conventions must not.
  const direction = p.rpm < 0 ? -1 : 1;
  const paths: DiscBacklashIntervals[] = [];
  for (const disc of discs) {
    const ring = contactInterval(p.profileClearance, disc.ringContacts.map(c => c.lever * direction));
    const output = contactInterval(p.outputClearance, disc.outputContacts.map(c => c.lever * direction));
    if (!ring || !output) return invalid;
    paths.push({ ring, output, path: addIntervals(ring, output) });
  }
  const total = intersect(paths.map(d => d.path));
  const ringOnly = intersect(paths.map(d => d.ring)), outputOnly = intersect(paths.map(d => d.output));
  if (total.lower > total.upper) return invalid;
  const maxMotion = Math.max(...paths.flatMap(d => [Math.abs(d.ring.lower), d.ring.upper,
    Math.abs(d.output.lower), d.output.upper]));
  return { method: 'linearized-clearance', outputDegrees: widthDegrees(total),
    ringOnlyDegrees: widthDegrees(ringOnly), outputOnlyDegrees: widthDegrees(outputOnly),
    lowerDegrees: total.lower * DEG, upperDegrees: total.upper * DEG,
    perDisc: paths as [DiscBacklashIntervals, DiscBacklashIntervals],
    approximationWarning: !(p.e > 0) || Math.max(p.profileClearance, p.outputClearance) / p.e > .05 || maxMotion > .01 };
}
