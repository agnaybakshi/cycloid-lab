> Historical implementation. Superseded by the [8 December smooth DXF and fixed-NURBS exporter](smooth-cad-export-2026-12-08.md), which passed native Fusion import and extrusion.

# Separate DXFs and native fitted splines — 30 November 2026

The export page now produces four independent R2000 DXF documents: `cycloid-disc-A.dxf`, `cycloid-disc-B.dxf`, `ring-rollers.dxf`, and `output-pins.dxf`. The ZIP contains those files and an import README. No combined multi-part DXF is offered. Each file preserves its part's assembled XY coordinates; import each into a different Fusion sketch with millimetres and zero insertion offsets.

Each disc file includes its bore and indexed output holes. Roller/pin files specify the outside contact circles; they do not invent bearing bores, race details or support shafts. Disc B retains the profile and hole indexing required by the two-phase mechanism.

## Smooth Fusion export

`src/fusionScript.ts` generates one `SketchFittedSpline` for each disc outline, using calculated profile points without a duplicated endpoint. Setting `isClosed = True` makes the spline periodic. Bores, holes and both roller patterns remain exact sketch circles. The script creates a new unsaved design with four sketches and does not generate thousands of outline lines or rename the root component.

`src/fusionSplineSampling.ts` selects points using a periodic chord-length cubic proxy, adding points where sampled error is greatest and preserving repeated-tooth symmetry. The proxy is not Autodesk's interpolator; it prepares an efficient candidate for the separate native check. Up to three prepared levels are available, with at most 4,096 fit points per spline. A 46-pin reference case produced levels containing 1,980, 3,780 and 4,095 points. One spline can still contain many fit points; this removes segmented side faces, not all native fitting cost.

The DXF outline remains a bounded polyline. Its chord approximation bound is not a bound on Fusion's fitted spline. The script therefore checks the actual native spline's closure, seam tangent and sampled deviation in both directions against a denser calculated reference. The checked value includes the reference polygon and evaluator stroke allowances. This is a **sample-based check**, not a certified global Hausdorff error bound or manufacturing tolerance. The default requested target is 0.001 mm. Coordinates retain substantially more than three decimal places.

Failure to satisfy the target, close the expected regions or stay within complexity limits produces an error instead of silently substituting segmented lines or accepting an inaccurate fit.

## Automated evidence

- `npm test`: 67 tests passed after the separate-file/UI changes, including connected download buttons, assembled phase indexing, exact circles and export validation.
- `npm run build` and `npm run check:render` passed. The static render and DOM tests do not establish live browser/WebGL behavior.
- `python scripts/validate-dxf.py`: 20 independent part documents across five configurations, zero parser errors or repairs. Python's ZIP reader independently checks central directories, filenames, CRCs and archived bytes. Maximum sampled ring-contact polygon discrepancy: 0.000548239 mm, below the requested 0.001 mm.
- `python scripts/validate-fusion-spline.py`: generated Python syntax, numerical helper and runtime contract checks. These checks do not emulate Fusion's fitting kernel or replace native verification.
- `python scripts/validate-fusion-cubic.py`: 11 comparisons of the periodic cubic solver against independent SciPy interpolation (maximum difference 1.065e-11), plus four full-outline sampled cycloid checks. Maximum sampled proxy deviation with reference/stroke allowances: 0.000474567 mm. This validates point preparation, not Autodesk's fitted curve. NumPy/SciPy are optional development dependencies.

The validation commands generate `output/fusion-export-validation.json`, `output/fusion-spline-helper-validation.json` and `output/fusion-cubic-validation.json`. These generated reports are not committed. Four additional part files for the 46-pin reference case passed parser, unit, entity-count and ZIP CRC/content checks.

## Native verification status

On 30 November, the first fitted-spline trial stalled while processing Disc A with 1,170 fit points. That revision restored sketch computation before fixing the spline. It eventually reached its second, 2,340-point attempt, indicating that the first fit had not met the native sampled target. This result motivated adaptive point selection instead of uniformly taking every nth reference point.

The revised generator suppresses profile display, batches creation/closure/fixing without pumping UI events while the spline is movable, and checks/rejects candidates while profile computation remains deferred. It computes closed regions once after adding the accepted outline and circles. These are performance improvements to test, not a guaranteed runtime bound. **Native import and extrusion of the revised script remain unverified.** The successful 27 November segmented-line import is not verification of this fitted-spline implementation.

Native verification must still check accepted fit deviation, closed sketch regions, solid extrusion, face counts, volume and axial placement for both discs. Automated Python/helper checks alone do not establish these outcomes.

## Autodesk references

- [SketchFittedSplines.add](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/fusion_SketchFittedSplines_add.htm): interpolation through a collection of fit points.
- [SketchFittedSpline](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/fusion_SketchFittedSpline.htm): closed/periodic geometry and fixed-state properties.
- [CurveEvaluator3D](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/core_CurveEvaluator3D.htm): curve evaluation and tolerance-controlled strokes used for checking the actual fit.

Historical combined example DXFs and unrelated CAD files are excluded from the public source and new release archives. Generate the current separate-file examples with `npm run export:example`.
