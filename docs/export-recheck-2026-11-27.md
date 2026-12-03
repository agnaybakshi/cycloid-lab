# Export recheck, 27 November 2026

**Historical verification record.** The combined-DXF and segmented-line Fusion exporters described here were superseded by the [30 November separate-DXF and fitted-spline revision](export-spline-2026-11-30.md). The native success below does not validate the current fitted-spline exporter.

## Earlier failed files

Two individual-disc files dated 10 November were inspected. One contained a closed 3,780-vertex polyline and seven circles on separate profile, bore and output-hole layers. It had no serialized layout objects and declared a 0.009762958009 mm profile bound. These files predated the 12 November exporter repair, so reusing them could not test that revision. Their inspection did not establish the cause of every reported import failure.

## Precision and file size

The exporter previously retained up to 12 decimal places in coordinates. Its default approximation tolerance, however, was coarser than 0.001 mm. Decimal places and curve approximation error are separate quantities.

This revision set the default tolerance to **0.001 mm**. Coordinate text retains **at least six and up to twelve decimal places**. Internal arithmetic remains full double precision. Circles are exact DXF circle entities; the cycloid outline is a bounded polygon.

The dense sampler uses the local second-derivative bound `M * delta_t^2 / 8`. A subsequent polyline simplification reserves a separate error budget. For each replacement chord, the largest source-vertex distance bounds all intervening source line segments, because distance to a convex segment is convex. Thus:

`final curve-to-chord bound <= dense curve-to-polygon bound + simplification bound + numerical allowance`.

The sum must remain below the requested tolerance. Tooth boundaries are retained. Tests check 35-fold rotational symmetry for the 36-pin reference, including eccentricity 0.790 mm near the cusp boundary. Final polygons are checked for self-intersection and for intersections with either indexed disc's hole pattern; a tolerance that destroys a closed material region is rejected.

For the 36-pin, 68 mm pitch-diameter, 5 mm roller-diameter, 0.750 mm eccentricity reference, the 0.001 mm export used **3,850** vertices per disc instead of **14,770** dense-sampler vertices. Its conservative final bound was approximately **0.000970058 mm**. This reduced the segmented sketch workload while retaining the polygon's approximation bound.

The independent DXF validator passed seven cases at 0.001 mm, including nonzero input phase, odd output count, clearances and separated layouts. The largest tested polygon ring-contact deviation was **0.000548239 mm**. A normalized file loaded in Fusion on 12 November was a separate historical test; it did not validate these revised approximation vertices or the later separate-file writer.

## Native Fusion fallback at this revision

At this revision, `createFusionScript` generated a Python script using Autodesk's API and Python's standard library. It created a new unsaved design with four sketches, reused shared sketch endpoints to close segmented disc outlines topologically, and added exact circles. It converted millimetres to Fusion's internal centimetres and checked the expected closed-region count after each sketch computed. It did not make network calls or read/write files.

Python syntax and embedded geometry checks did not establish successful execution inside Fusion. The native test below supplied separate evidence for one reference case. Current download instructions are in the [README](../README.md#cad-and-data-interchange); the current script uses fitted splines rather than these segmented outlines.

Autodesk references: [internal units](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/Units_UM.htm), [creating a script](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/WritingDebugging_UM.htm), and [shared sketch endpoints](https://help.autodesk.com/cloudhelp/ENU/Fusion-360-API/files/ConstructionPlaneSample_Sample.htm).

## Browser downloads

This revision attached download anchors to the page before clicking and kept blob URLs available for 60 seconds instead of one second. This avoided an unnecessarily early release while a browser started a larger CAD download. It was a compatibility improvement, not a reproduction of a specific reported browser failure.

## Root-component name failure

A native Fusion traceback identified `root.name = 'Cycloid Lab - ' + DATA['layout']` as failing with `RuntimeError: 3 : root component name cannot be changed`. This was an exporter bug before sketch creation, unrelated to the numerical profile or dimensions. Removing the nonessential assignment left Fusion's root name unchanged while retaining the four sketch names.

The patch preserved the embedded geometry byte-for-byte. Four patched Python files passed syntax parsing, 13 focused export tests passed, and the production build passed. A regression test rejects root-component name assignments in generated scripts.

The repaired segmented-line script then completed in native Fusion for a 46-ring-roller / 6-output-pin reference case: **DISC_A: 8 closed regions; DISC_B: 8; RING_ROLLERS: 46; OUTPUT_PINS: 6**. Each disc had 4,860 outline vertices and a declared profile bound of 0.000935185642 mm. This verified native sketch creation for that case; it did not establish DXF import, extrusion, all-design compatibility or successful native operation of the later fitted-spline implementation.
