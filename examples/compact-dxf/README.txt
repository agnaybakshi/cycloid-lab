Cycloid Lab - four separate DXF parts

Units: millimetres. Input phase: 0.000000 radians.
All files use the same assembly origin and XY axes. Keep insertion offsets at zero.

cycloid-disc-A.dxf: Disc A outline, bore and 6 output holes.
cycloid-disc-B.dxf: Disc B outline, bore and 6 correctly indexed output holes.
ring-rollers.dxf: 21 ring roller outside circles.
output-pins.dxf: 6 output roller outside circles.

Fusion: Insert each file into a separate sketch. Do not combine the files in one sketch.
Extrude A from z=0 by 6.000000 mm.
Extrude B from z=7.000000 mm by 6.000000 mm.
Roller circles specify outside contact diameters, not bearing bores or race details.

Each cycloid outline is ONE closed periodic cubic SPLINE (requested profile tolerance 0.001000 mm). Holes and roller/pin outlines are exact CIRCLE entities. Do not explode the spline into line segments. The Fusion script imports identical spline geometry directly. Download fresh exports: old polyline DXFs are not converted automatically.
