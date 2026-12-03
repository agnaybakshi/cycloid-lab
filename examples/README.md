# Cycloid Lab export examples

Use `compact-dxfs.zip` or `reference-36-pin-dxfs.zip` for the current DXF exports. The corresponding `compact-dxf/` and `reference-36-pin-dxf/` folders contain the same files without needing to unzip them:

- `cycloid-disc-A.dxf`: first disc outline, bore and output holes.
- `cycloid-disc-B.dxf`: second disc outline, bore and correctly indexed output holes.
- `ring-rollers.dxf`: fixed ring roller outside circles.
- `output-pins.dxf`: output roller outside circles.
- `README.txt`: units, placement and extrusion instructions for that design.

In Fusion, insert each DXF into its own sketch in millimetres. Keep all XY insertion offsets at zero: the four files share the assembly origin. Follow the design's `README.txt` for disc thickness and axial placement. Do not put both overlapping disc outlines into one sketch.

DXF disc outlines are closed polylines. For a smooth outline with fewer extrusion faces, use the generated Fusion script in `compact-fusion/CycloidLabImport/` or `reference-36-pin-fusion/CycloidLabImport/`. Add that folder through Fusion's **Scripts and Add-Ins** dialog and run `CycloidLabImport`. It creates one closed fitted spline per disc, plus the holes, ring rollers and output pins. The script checks the fitted shape inside Fusion before completing; the file audit alone does not verify native Fusion import or extrusion.

The SVG files are previews. Design JSON files preserve the input parameters. Regenerate the current examples with `npm run export:example`.

## Historical and local files

`legacy-dxf/`, when present in the working folder, preserves obsolete combined DXFs and earlier local-origin disc exports for reference. Use the new folders or ZIP bundles above instead. Legacy DXFs are not regenerated or included in source release packages.

User-specific STEP designs in this working folder are retained locally and excluded from source release packages. They are not generated simulator examples.
