import type { Params } from './model';
export const minimumOutputHoleDiameter = (p: Params) => 2 * (p.outputPinRadius + p.e);
export const outputHoleDiameter = (p: Params) => minimumOutputHoleDiameter(p) + 2 * p.outputClearance;
/** Inverse geometry, not a second independent parameter or a clamped fit. */
export function withOutputHoleDiameter(p: Params, diameter: number): Params {
  if (!Number.isFinite(diameter)) throw new Error('Output hole diameter must be finite.');
  const clearance = diameter / 2 - p.outputPinRadius - p.e;
  // Cancel only floating point subtraction noise at an exactly tangent fit.
  return { ...p, outputClearance: Math.abs(clearance) < 1e-12 ? 0 : clearance };
}
