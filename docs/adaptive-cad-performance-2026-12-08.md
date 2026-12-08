# Adaptive smooth CAD export: performance repair, 8 December 2026

**Native Fusion import and extrusion verification for this revision is pending.** The available Fusion session was already unresponsive in the older fitted-spline operation. Restarting it could discard unsaved work, so a restart requires the user's permission. The earlier uniform-spline test on a different geometry does not certify this revision or its performance on the cases below.

## Demonstrated causes

The reported progress message, `2070 fit points; attempt 1 - creating one fitted spline`, came from the older installed exporter. It passed 2,070 editable fit points to Fusion's `sketchFittedSplines.add` on its first attempt, with larger retry sets. One spline entity still leaves the CAD sketch solver a large fitting problem.

The archived separate-DXF export used a different old representation: each disc outline was a closed `LWPOLYLINE` with 4,860 straight segments and no `SPLINE` entity. Extruding that outline creates separate planar side faces rather than a smooth outer face.

The replacement fixed-NURBS route avoids the editable fit-point solve, but its initial uniformly spaced spline still required 12,378 control points per disc for the two sharper 46-pin profiles below. A single CAD face is not necessarily inexpensive: its underlying spline can still contain a large control net. Updating the website also does not replace an already installed Python script or convert an existing downloaded DXF.

## Current representation and accuracy requirement

The requested tolerance remains **0.001 mm**, or **1 micron**, in both regression cases. The exporter must reject a curve it cannot certify at the requested tolerance; it must not silently relax that setting or fall back to straight segments.

The revised curve is one geometrically periodic, C2 cubic B-spline with **nonuniform, adaptively placed knots**. Its poles are solved in the exporter. Fusion receives the resulting control points and knot vector through the fixed-NURBS API, and the DXF contains the same curve as a `SPLINE`. Holes and roller/pin outlines remain exact circles.

Adaptive refinement inserts knots where the profile requires them instead of increasing the resolution around every part of every lobe. The selected knot intervals are repeated consistently around the lobes. A cyclic interpolation system determines the poles, and three intervals extend across each end of the periodic domain to preserve the seam.

For every accepted verification interval, with analytic profile `q` and spline `S`, the calculation checks:

`max |S - q| <= max(endpoint errors) + (sup |S''| + sup |q''|) h^2 / 8`.

The spline second derivative is linear inside each cubic span. Its norm is bounded by the endpoint norms, using an equivalent cubic Bezier representation for calculation only. The analytic derivative bound includes the roller-normal offset. Subdivision tightens the bound without adding CAD edges.

Tooth symmetry reduces repeated verification work. Differences between rotated equivalent Bezier control polygons provide a convex-hull bound on numerical symmetry error, including effects of unequal knot spacing. This bound and a numerical reserve are added. Acceptance uses 95% of the requested tolerance, leaving 5% for serialization and native representation. Computation uses floating-point arithmetic, not rigorous outward-rounded interval arithmetic.

The curve is also tessellated temporarily for intersection and hole-clearance checks. Those validation segments are not exported as CAD outline edges. The native script checks its imported curve against the serialized spline before reporting success. These checks do not establish manufacturing accuracy or physical gearbox performance.

Knot parameters retain 17 significant digits, with DXF knot tolerance 1e-14. This avoids rounding short intervals enough to disturb the periodic seam. The parser audit accounts for ezdxf normalizing the extended knot domain; it evaluates the imported curve in the evaluator's actual parameter domain. Verification work is bounded to 4,096 intervals per span before refinement and 250,000 intervals overall before an explicit failure; an exhausted budget cannot accept an unverified curve.

## Regression geometries

Both fixtures use 46 ring rollers, a ring pitch diameter of 92 mm, ring roller OD 3.5 mm, output pitch diameter 44 mm, output roller OD 5 mm, disc bore diameter 26 mm, disc thickness 5 mm and inter-disc gap 3 mm. Added profile relief and output clearance are zero. These are separate designs and must not be substituted for one another.

| Fixture | Eccentricity | Output count | Uniform control points/disc | Adaptive control points/disc | Adaptive continuous bound |
| --- | --- | --- | --- | --- | --- |
| A | 0.930 mm | 6 | 12,378 | 2,433 | 0.000949110 mm |
| B | 0.928 mm | 8 | 12,378 | 2,433 | 0.000949993 mm |

Both adaptive curves have 2,430 internal spans: about **80% fewer control points** than the uniform representation. These spans belong to one curve; they are not individual sketch line segments. Independent SciPy B-spline evaluation at four off-grid offsets per span across the full profiles gave maximum sampled deviations of approximately 0.000883119 mm for A and 0.000764938 mm for B. Sampled checks support the continuous-bound calculation but do not replace it.

Fixture A was recovered from the older installed script's geometry. Regenerating its original reference reproduced all outline points and circles within 1.47e-14 mm. Fixture B is a separately saved candidate. Their material, load and loss settings are irrelevant to this export comparison.

The adaptive fit is not numerically identical to the old fit; it preserves the requested error bound rather than preserving every old control point. Reducing control-point count is a complexity improvement, **not a measured guarantee of a particular Fusion runtime, memory use or face count**.

## Validation status and remaining native check

- The exact older fitted-spline call and segmented-DXF representation were identified from their saved files.
- The two fixture curves meet the unchanged 0.001 mm continuous-bound criterion in the exporter and the independent full-profile sampling described above.
- All 81 application/model/export tests pass. Independent ezdxf checks pass for 36 files across nine cases, including both fixtures and nonzero phases. ZIP integrity, closure, hole indexing and circle dimensions pass; the largest sampled ring-contact discrepancy is 0.000397478 mm at a requested 0.001 mm tolerance. The production build and render check pass.
- The generated Python evaluator agrees with independent SciPy evaluation of the serialized spline. This is a numerical representation check outside Fusion, not a native CAD import or extrusion test.
- Native import and extrusion timing, resulting face counts, and responsiveness for the adaptive revision remain **pending**. The test must cover both the Python and separate-DXF routes on these actual fixtures once Fusion is available again.
- Previous results in [the uniform-spline report](smooth-cad-export-2026-12-08.md) are historical evidence for that revision and its geometry only. They must not be reported as a successful adaptive-export test.

The deliverable is smooth nominal CAD geometry at the selected approximation tolerance. It is not a measurement of print accuracy, running clearance, backlash, strength, efficiency or hardware suitability.
