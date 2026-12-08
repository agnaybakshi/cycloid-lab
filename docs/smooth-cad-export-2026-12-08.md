# Smooth CAD export verification - 8 December 2026

The old DXF writer emitted a closed `LWPOLYLINE`. Every straight edge became a separate planar side face on extrusion. More coordinate precision or a finer chord tolerance increased the number of faces; neither changed the entity into a spline.

## Current export

- Four separate R2000 DXFs remain: discs A/B, ring rollers, output pins. Each disc now has **one closed cubic `SPLINE`**, plus exact `CIRCLE` holes. No outline `LINE`, `POLYLINE` or `LWPOLYLINE` entities are emitted.
- The Fusion script imports the **same control points and knot vector** using `SketchFixedSplines.addByNurbsCurve`. It creates no editable fit-point array and does not refit the curve. Regenerate in Cycloid Lab to change this fixed outline.
- Both routes keep the existing two-phase transforms, indexed holes, millimetre units, 0.001 mm default profile tolerance and 6-12 decimal-place coordinates. They create four sketches, not bearing internals or a complete manufactured gearbox.
- SVG/CSV/OpenSCAD still use the existing polygon sampler. Their representation is distinct from the smooth CAD exports.

## Curve and error calculation

The curve is a uniform, geometrically periodic, C2 cubic B-spline interpolating analytic cycloid samples. Its poles solve the cyclic system

`C[i-1] + 4 C[i] + C[i+1] = 6 q(t[i])`.

Three repeated end poles and a simple extended uniform knot vector preserve position, tangent and second derivative across the seam. Resolution increases until a continuous deviation bound passes. For an interval inside one spline span:

`max |S-q| <= max(endpoint errors) + (sup|S''| + sup|q''|) * h^2 / 8`.

The analytic-profile derivative bound includes the roller-normal offset. The spline second derivative is linear within each span, so its norm is bounded by its endpoint norms. Intervals are subdivided for verification. Tooth symmetry reduces the calculation; measured pole-symmetry error and a numerical reserve are added. The calculation uses floating-point arithmetic, not interval arithmetic. It leaves 5% of the requested tolerance for serialization/native representation. Excessive complexity or failure to meet the bound rejects the export; it never falls back to line segments.

Fusion accepts this full extended-knot representation with `createNonRational(..., False)`. The curve itself is closed and C2 periodic; the API's `isPeriodic=True` convention rejected this knot array. Native samples and endpoint closure are checked after creating the fixed spline. DXF uses the standard closed/periodic/planar flag 11. Native DXF import produces a `SketchControlPointSpline`.

The spline is also flattened with a bounded chord error for intersection and hole-clearance checks. That temporary polygon is used only for validation; its segments are never exported as CAD edges.

## Native Fusion evidence

Tested in installed Fusion **2707.1.23**, using the recovered 46-ring-roller reference: R=45 mm, roller radius=2.5 mm, eccentricity=0.82 mm, six output pins at radius 22 mm, pin radius=2.5 mm, bore radius=13 mm, disc thickness=5 mm, gap=3 mm, zero added clearances. The original user documents were preserved. Two new unsaved test documents were created for the successful run.

| Check | Fusion script | Four DXFs |
| --- | --- | --- |
| Disc outlines | 1 fixed spline each | 1 control-point spline each |
| Outline line segments | 0 | 0 |
| Disc sketch curves | 1 spline + 7 circles | 1 spline + 7 circles |
| Closed disc sketch regions | 8 each | 8 each |
| Extruded outer side faces | **1 per disc** | **1 per disc** |
| Total solid faces | **10 per disc** | **10 per disc** |
| A axial extent | 0-5 mm | 0-5 mm |
| B axial extent | 8-13 mm | 8-13 mm |
| Maximum sampled native representation error | < 2.2e-14 mm | < 6.6e-13 mm |

Both discs produced solid bodies, with one curve per profile loop. Hole centres/radii, sketch counts and volume versus profile area times thickness were checked. Volume uses Fusion's high-accuracy numerical properties; A/B numerical integration results differ by about 0.086 mm3 on a roughly 24,510 mm3 disc. The script import took about 1.88 seconds; the entire script-and-DXF import/extrusion test took about 15.16 seconds on this machine. These timings and face counts are evidence for this case, not guarantees for every design or CAD system.

Machine-readable results: [native report](smooth-cad-native-2026-12-08.json). Reproducible harness: `scripts/fusion-native-spline-qa.py`, run beside the generated `geometry.py` and four DXFs. It creates new unsaved documents and writes its own `native-qa.json` only.

## Automated evidence

- Independent `ezdxf` parsing: 20 part files across five configurations/phases, no parser errors or repairs; ZIP CRCs and bytes also checked. Largest sampled ring-contact discrepancy: 0.000136285 mm at 0.001 mm requested tolerance.
- Independent SciPy B-spline evaluation agrees with the generated Python evaluator within 5.83e-14 mm; position, first derivative and second derivative agree across the periodic seam.
- Regression coverage includes the entire 21-, 36-, 46- and 12-pin profiles, a 36-pin near-cusp configuration, precision, part isolation, units, hole indexing, download controls and visible export descriptions.

Native tests validate CAD representation and extrusion. They do not establish load capacity, print accuracy, contact stresses, efficiency or physical gearbox performance. Old downloaded DXFs/scripts remain old: refresh the simulator and export again.

## Autodesk references

- [DXF SPLINE entity](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-E1F884F8-AA90-4864-A215-3182D47A9C74.htm)
- [NurbsCurve3D.createNonRational](https://autodeskfusion360.github.io/FusionAPIReference/Fusion_API_Documentation/files/NurbsCurve3D_createNonRational.htm)
- [SketchFixedSplines.addByNurbsCurve](https://autodeskfusion360.github.io/FusionAPIReference/Fusion_API_Documentation/files/SketchFixedSplines_addByNurbsCurve.htm)
