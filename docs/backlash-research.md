# Angular backlash from the entered clearances

Research and independent derivation, 27 November 2026.

## Quantity and scope

The useful quantity for this workbench is **output angular free play with the input shaft locked**, measured from the negative contact stop to the positive contact stop. Report the complete reversal width in degrees, not a one-sided angle and not an input-shaft angle. Arcminutes are degrees multiplied by 60.

This is a rigid, first-order clearance calculation. It includes the entered normal profile relief and extra radial clearance of the output holes. It does not include bearing internal clearance, fit errors, actual print errors, eccentric runout, housing/shaft deflection, tooth compliance, frictional hysteresis, preload, or a motor that moves instead of holding the input perfectly. A result of zero means zero clearance in this ideal model; it does not promise a zero-backlash printed gearbox.

Manufacturers use different definitions. Nabtesco's measured backlash includes the zero-torque width of a loaded hysteresis loop, whereas purely geometric free travel is a narrower concept. Do not label this calculation as a prediction of measured hysteresis or loaded lost motion. [Nabtesco's definition and measurement description](https://www.nabtescoprecision.com/gearbox-backlash/).

## First-order contact constraints

All angles below are radians. At a chosen input phase, the two eccentric centres are fixed. Let `delta_d` be the small extra rotation of disc d around its own eccentric centre, and `delta_o` the small extra rotation of the output carrier. Each disc can move independently until it meets a ring roller or output pin. Both discs constrain the same output carrier.

For ring roller i, let `q_di` be the nominal disc-centred contact vector and `n_di` the outward profile unit normal. With the 2D cross product `cross(x,y) = x.x*y.y - x.y*y.x`, the signed normal displacement per unit disc rotation is:

```text
a_di = cross(q_di, n_di)                         [mm]
ring gap ≈ c_r - a_di * delta_d                  [mm]
ring gap >= 0
```

Here `c_r` is `profileClearance`, a one-sided normal distance. It is not a diameter allowance. The existing profile offset moves a nominal contact inward by `c_r * n_di`; this change does not alter the cross-product moment arm because `cross(n_di,n_di)=0`.

For a constraint family `c - l_i*x >= 0`, define its allowed interval:

```text
L_plus  = max_i(max(l_i, 0))
L_minus = max_i(max(-l_i, 0))
I(c,l) = [ -c / L_minus, +c / L_plus ]
```

An absent positive or negative lever means that direction is unbounded by this first-order family, not zero backlash. Valid ordinary multi-pin configurations have both signs. Compute `I_ring,d = I(c_r, a_di)` using every ring pin, not only pins loaded in the current torque-direction force model.

For output pin j, let `A_j` be the nominal output-pitch-circle vector and `E_d` the fixed eccentric vector. The hole radius is `r_pin + e + c_o`, so the available centre-separation allowance is `e + c_o`. The exact circular containment condition is:

```text
distance_j = | E_d + Rot(delta_d) A_j - Rot(delta_o) A_j |
distance_j <= e + c_o
```

The nominal distance is e. Differentiation at `delta_d = delta_o = 0` gives:

```text
b_dj = cross(A_j, -E_d/e)                        [mm]
output gap ≈ c_o - b_dj * (delta_o - delta_d)     [mm]
```

Therefore `I_output,d = I(c_o, b_dj)` is the allowed relative angle `delta_o - delta_d`. The minus sign in the output unit normal is intentional: for `A=(R,0)` and `E=(0,e)`, positive output rotation initially reduces the centre separation, giving `b=-R` and increasing the gap. Independent central differences of the exact distance confirmed this sign in three orientations, with derivative differences below `1.1e-8 mm/rad` at a `1e-7 rad` step.

For each disc, the carrier's allowed interval is the sum of the two intervals:

```text
I_path,d = [ I_ring,d.lower + I_output,d.lower,
             I_ring,d.upper + I_output,d.upper ]
```

The physically common carrier must satisfy both discs:

```text
output_lower = max(I_path,A.lower, I_path,B.lower)
output_upper = min(I_path,A.upper, I_path,B.upper)
backlash_deg = (output_upper - output_lower) * 180/pi
```

There is no division by reduction ratio here: the variables already describe output/carrier angular movement. There is also no weighting by the imposed A/B torque share; unloaded free play is a geometric constraint problem. Two discs are parallel constraint paths, so their free plays are intersected, not added. Within a path the ring and output allowances are in series, so their intervals are added.

Ring-only and output-hole-only scenarios can be evaluated by setting the other clearance to zero. Their independently sampled maxima generally should not be added to obtain total backlash, because the limiting disc, pin and phase can change.

## Relation to published methods

The supplied Qi et al. paper, *Design principle and numerical analysis for cycloidal drive considering clearance, deformation, and friction* (2024), solves no-load output contact in §3.3.1 and ring contact in §3.4.1 before including elastic load response. Its §4.1.2 separates the zero-load locked-eccentric backlash from additional deformation under torque. The present interval calculation is a local rigid approximation to that first-contact principle, **not an implementation of its nonlinear CDFM solver**. The paper primarily uses a different fixed/output member configuration, so its angles must not be copied without transforming the mechanism convention. [Paper DOI](https://doi.org/10.1016/j.aej.2024.01.077).

The supplied Li et al. paper, *A New Tooth Profile Modification Method of Cycloidal Gears in Precision Reducers for Robots* (2020), §4.3, identifies the first opposing tooth pair to touch when reversing. This supports using the most restrictive contact rather than averaging clearances. The paper's modified profiles and ring/disc angle convention differ from this implementation. [Paper](https://www.mdpi.com/2076-3417/10/4/1266).

For this nominal one-tooth-difference curve, the continuous maximum ring moment arm is `e*(N-1)`. Consequently, uniformly relieved ring-only backlash approaches `2*c_r/(e*(N-1))` radians when a pin lies at each maximum arm. Discrete pin placement can produce slightly larger values. This agrees with the pure equidistant-modification term in §2.1.2, Eqs. (4)–(5), of *Multi-Objective Optimization Design of Cycloid-Pin Gears Based on RV Reducer Precision Transmission Performance* (2024). Its output-mechanism equation concerns RV crank bearings, so it is **not** the formula for this simulator's circular output holes. [Paper](https://www.mdpi.com/1996-1073/17/3/654).

Similarly, the continuous maximum output arm is the output pitch radius `R_o`, giving a convenient output-only small-clearance comparison `2*c_o/R_o` radians. The discrete calculation retains the pin count and phase instead of assuming that a pin always lies at the largest arm.

## Accuracy limits and validation suggestions

- Evaluate across the assembly repeat already used by the model, and state that maxima/minima are sampled. Odd output-pin counts and the two disc phases are useful tests; they expose asymmetric directional limits that even counts can conceal.
- A small angle alone does not ensure accuracy when `e` is tiny. The change in output centre separation is nonlinear; `c_o/e` is a useful warning indicator. Proximity to a profile cusp also makes ring-contact migration more important.
- Any threshold on small angle or clearance/eccentricity is a screening convention, not a proved error bound. State its value and why it is used. Large clearances require exact nonlinear contact searches and should not receive a precise-looking validated prediction.
- Check zero clearances, dimensional scaling, proportional response as both clearances approach zero, signs by finite differences, containment against independently evaluated exact output-hole circles, and phase-convergence of reported ranges.
- Additional uncertainty can only be quantified after obtaining actual bearing clearances, measured manufacturing dimensions and load/compliance data. Do not invent a universal printed-gear correction factor.

The interface raises an approximation flag when either entered clearance exceeds 5% of eccentricity, an individual ring/output one-sided interval exceeds 0.01 rad, or nonzero profile relief accompanies an offset factor below 0.05. These are disclosed heuristic screens; passing them does not certify the prediction. Invalid/unbounded first-order contact families return an undefined value rather than zero.

## Implemented checks

`src/backlash.test.ts` checks zero gaps, signs against independent geometric distance derivatives, both-disc feasibility at each endpoint and blocking immediately beyond it, individual-clearance monotonicity, dimensional scaling, and independence from load, rpm, material stiffness and imposed disc load split. It also compares output-only predictions with a bisection search using the exact circular-hole containment equation: errors decrease quadratically as clearances shrink for checked odd/even pin counts. This checks the local approximation, not a nonlinear ring-profile contact solver. `src/backlashRendering.test.ts` verifies the ideal-zero explanation, unknown values, degree labels and approximation notice.

The phase graph spans one input turn. Summary extrema cover the union of that displayed grid and the complete-assembly-repeat grid; the mean uses only uniformly sampled assembly-repeat points. Neither grid establishes an exact global extreme. Numerical values remain double precision and the display retains at least three decimals.

For a prototype comparison, lock the input mechanically, apply small opposing output torques sufficient to reach contact, and record the difference in output angle. Repeat at several input positions. Increasing test torque adds deformation and friction-dependent hysteresis, so record the torque along with the angle and do not compare loaded travel directly with this unloaded geometric result.

The three supplied papers have been consulted for this addition: Qi and Li directly support the first-contact/backlash scope above; Dion's friction/compliance treatment does not supply a transferable clearance-to-backlash calibration for this printed design.
