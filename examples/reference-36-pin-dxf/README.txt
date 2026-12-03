Cycloid Lab - four separate DXF parts

Units: millimetres. Input phase: 0.000000 radians.
All files use the same assembly origin and XY axes. Keep insertion offsets at zero.

cycloid-disc-A.dxf: Disc A outline, bore and 6 output holes.
cycloid-disc-B.dxf: Disc B outline, bore and 6 correctly indexed output holes.
ring-rollers.dxf: 36 ring roller outside circles.
output-pins.dxf: 6 output roller outside circles.

Fusion: Insert each file into a separate sketch. Do not combine the files in one sketch.
Extrude A from z=0 by 5.000000 mm.
Extrude B from z=6.000000 mm by 5.000000 mm.
Roller circles specify outside contact diameters, not bearing bores or race details.

DXF cycloid outlines are closed line-segment polylines (requested approximation tolerance 0.001000 mm). For a smooth outline and fewer extrusion faces, use the separate Fusion fitted-spline script. Its interpolation is checked inside Fusion and is not covered by the DXF polyline error bound.
