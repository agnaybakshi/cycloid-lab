# Numerical precision audit — 27 November 2026

`scripts/validate-precision.ts` independently reevaluates the normal-offset profile, refines every sampled local minimum and compares area/perimeter with a 16,384-panel-per-lobe integration. Results are recorded in `output/precision-validation.json`. This verifies implementation consistency, not measured gearbox performance.

## Corrections and results

The geometry calculation previously selected its minimum pressure angle from 1,025 points. That could change the third displayed decimal: Li's geometry produced 41.842500043° rather than the independently refined 41.842473182°; the 36-pin design at e=0.79 mm produced 30.253599335° rather than 30.253335051°. Each strict local-minimum bracket is now refined before reporting the geometry minimum. The plotted profile remains sampled.

Four cases were checked: the default design; N=36, R=34 mm, r=2.5 mm, e=0.75 mm; the same design at e=0.79 mm; and Li's published N=40, R=82 mm, r=3.5 mm, e=1.5 mm geometry. The largest errors against this independent calculation are below 1e-8° for the pressure minimum, 1e-7 mm² for area, 1e-7 mm for perimeter and 1e-6 mm for the outer-hole ligament. Exact values appear in the report. These are checked cases, not certified error bounds over every permitted input.

## Output-hole size

For a circular output roller in this eccentric mechanism:

```text
hole diameter = output roller diameter + 2 × eccentricity + 2 × extra radial clearance
extra radial clearance = (hole diameter − output roller diameter) / 2 − eccentricity
```

The hole centre orbits its corresponding output-roller centre at radius e. Therefore, the hole must contain a circle of radius `roller radius + e`; a smaller hole interferes under the model's ideal kinematics. A larger hole adds radial clearance. Output-hole diameter is not the same as output-roller diameter, and their diameter difference is not just manufacturing clearance: it includes the required 2e motion allowance. This construction agrees with Qi et al.'s ideal output pin-hole geometry (Eq.1, supplied paper).

The existing radius-based parameter schema can express direct diameter input exactly through the second equation. No dimensions need to be rounded internally. Tests use submillimetre dimensions and confirm that changing the hole diameter changes area, mass and geometric ligaments. The force solver intentionally uses nominal zero-clearance contacts; increasing hole size does not simulate delayed contact, backlash or load redistribution.

## What three decimals do and do not establish

Geometry arithmetic uses JavaScript double precision. Displaying 3–6 decimals does not itself increase numerical convergence, CAD curve accuracy, printer accuracy or physical model accuracy. CAD coordinate decimal precision and the maximum profile approximation error are separate settings.

Cycle extrema remain sampled estimates. For the 36-pin e=0.79 mm case, increasing the requested resolution from 120 to 360 steps changes peak Hertz pressure from approximately 3052.598 MPa to 3059.308 MPa, while mean estimated efficiency changes from approximately 87.178845% to 87.178652%. These results do not demonstrate third-decimal convergence of the peak pressure. The 8192-sample averaging cap also means that 360 and 720 can use the same averaging grid; identical results then are not independent evidence of convergence.

Force distribution assumes equal nominal contact stiffness, an imposed A/B torque split and no friction feedback. Hertz pressure assumes elastic isotropic line contact. Efficiency uses the stated sliding/effective-friction loss model; freely spinning bearing rollers, calibrated bearing drag, total hardware backlash, deformation, fatigue and thermal limits are not solved. A separate first-order clearance-backlash estimate is now documented in backlash-research.md. More displayed digits must not be presented as experimentally established accuracy for these quantities.

The existing published Li discrepancy remains: independently derived geometry gives a minimum near 41.842473°, whereas the paper reports 42.24°. The implementation is not adjusted to force that reported value.
