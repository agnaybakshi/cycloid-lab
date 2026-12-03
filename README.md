# Cycloid Lab

[Open the live simulator](https://agnaybakshi.github.io/cycloid-lab/) · [Deployment checks](https://github.com/agnaybakshi/cycloid-lab/actions/workflows/pages.yml)

Design guides: [Eccentricity limits](https://agnaybakshi.github.io/cycloid-lab/eccentricity-limits/) · [Pressure angle](https://agnaybakshi.github.io/cycloid-lab/pressure-angle/) · [Fusion/DXF export](https://agnaybakshi.github.io/cycloid-lab/fusion-export/) · [Equations and validation](https://agnaybakshi.github.io/cycloid-lab/validation/)

An equation-driven browser workbench for a **single-stage, fixed-ring, two-phase cycloidal reducer**. Two parallel discs always have eccentric phases 180 degrees apart. The ring has `N` pins and each disc has `Z = N - 1` lobes; the signed speed ratio is `-Z`.

This is a research prototype with tested nominal geometry and explicitly bounded engineering estimates. It is not an experimentally validated gearbox digital twin or a rated-load calculator.

## Run locally

Requirements: Node.js 22.12+ and npm. Node.js 25 was used during development.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite, normally **http://127.0.0.1:5173**. The Windows launcher `Start-CycloidLab.cmd` runs the development server from this directory. It installs locked dependencies if `node_modules` is absent.

```sh
npm test                 # numerical geometry, physics and export regression tests
npm run validate:model   # reproducible reference/convergence report
npm run validate:precision # independent profile, pressure and hole-size audit
npm run validate:dxf     # independent DXF audit (Python with ezdxf required)
npm run check:render     # static application render smoke check
npm run build            # TypeScript check and production bundle
npm run preview          # serve the production bundle
npm run export:example   # regenerate the example CAD sketches and project
npm run package          # source/static ZIPs in output/ (requires Python 3)
```

The generated `dist/` folder can be served by any static HTTP server. Fonts and assets are bundled locally. There is no account, telemetry, backend, or cloud dependency for calculations. Design parameters are saved to this browser's local storage; use JSON export for durable, portable project files.

## GitHub Pages deployment

The [Pages workflow](.github/workflows/pages.yml) installs locked dependencies, runs the automated tests and static render check, builds the app, includes dependency license notices, and deploys `dist/`. Configure the repository's **Settings > Pages > Source** as **GitHub Actions**. Pushes to `main` and manual workflow runs deploy; pull requests run the build checks without deploying.

The workflow sets `CYCLOID_BASE_PATH` to `/<repository-name>/`, which is `/cycloid-lab/` for this repository. Vite uses that path for the hosted assets. Local development and builds without the variable default to `/`.

The first deployment on 2026-12-03 passed all 67 tests, the static render check and the production build. The public page and its referenced JavaScript and CSS returned HTTP 200. Live browser interactions were not verified because the browser automation tool could not establish the current URL; these deployment checks do not validate physical gearbox performance or native Fusion import.

Saved designs remain in the visitor's browser. Moving between the local app and the hosted page does not transfer that storage; export/import design JSON or a library backup to move designs.

The build also publishes a visible HTML introduction, four static design guides and a [sitemap](https://agnaybakshi.github.io/cycloid-lab/sitemap.xml), with canonical URLs, application/article metadata and social previews. These pages can be read without JavaScript. Build checks verify the generated pages and internal links. See [search visibility setup](docs/search-visibility.md) for the remaining Search Console ownership verification and sitemap submission steps; deployment alone does not establish indexing or ranking.

## Use the workbench

1. Start with the compact preset, a low-ratio example, or the Li paper's **profile geometry**. The selector shows the preset matching the current parameters and switches to **Custom design** when values differ. Other dimensions and operating values in the paper preset remain illustrative.
2. Change geometry, output pin arrangement, speed and output load in the left panel. Numeric changes apply on Enter or when the field loses focus. Circle-size inputs use **diameters**: ring pitch circle, ring/output rollers, disc bore, output pitch circle and effective bearing-friction diameter. Eccentricity, thickness, gap, normal profile relief and extra output radial clearance remain distances; they are not doubled.
3. Use the phase slider or playback button. Playback speed is separate from physical rpm. Motion continues across complete input turns; the output does not reset at 360 degrees.
4. Switch between **2D plan** and **3D assembly**. In 2D, drag to pan, scroll to zoom, hide either disc for inspection, or enable guides and contact-force overlays. Both discs remain in the calculation when hidden. In 3D, orbit, zoom, switch projection or explode the assembly.
5. Inspect contact loads, pressure-angle distributions, Hertz pressure, power loss, efficiency and torque traces. Hover or tap a graph to inspect sampled values, or focus it and use the arrow keys. The **i** buttons open keyboard-accessible explanations of a quantity, the effects of increasing/decreasing it, and its limitations. Escape closes the explanation and returns focus to its button.
6. Run a one-variable parameter study. It keeps other inputs fixed, rejects invalid geometries and exports its results as CSV.
7. Enter **Output hole diameter** directly. The minimum is `roller diameter + 2 × eccentricity`; any extra diameter is twice the extra radial clearance. Changing the hole leaves the roller diameter unchanged. Changing eccentricity or roller diameter preserves extra clearance and updates the hole diameter. An undersized hole produces a geometry error.
8. Use **Save / shortlist** or **Saved designs** to name candidates, add notes, star favourites, load or update a selected design. **Upload JSON** accepts a design file from your computer, loads its parameters, and saves a new library entry named after the file. It also accepts library backups, merging their entries without replacing existing designs. **Open design** in the header loads an individual JSON directly into the workbench. Saving a new candidate preserves existing entries. Deleting has an undo action. The library belongs to this browser and address (including port); **Back up library** downloads a portable JSON copy.
9. Use **All values** for the calculation register, **Equations & sources** for the model definition, and **Export** for CAD and reproducibility files.

Dimensions and numerical readouts display at least three decimal places, while counts stay integral and tiny values use scientific notation. More entered digits are retained; saved parameters and calculations use full double precision. Chart axes use compact labels; inspected samples retain at least three decimals. Help dialogs use concise definitions and, where helpful, dimensioned diagrams showing the current design. Diagrams are schematic, not to scale.

Geometry errors suspend simulation and exports. Notices explain thin ligaments, clearances, unequal load share, zero speed and approximation limits. An error-free geometry is not a strength or manufacturing certification.

## Profile limits and graph conventions

The eccentricity limit is calculated from the finite-roller offset condition `1 - (r + c) * kappa_base,max > 0`, where `r` is roller radius and `c` is normal profile relief. The simpler generating-curve condition `e < R/N` is also required, but does not prevent finite rollers from creating cusps or folded profile sections. The limit panel remains available when a proposed eccentricity makes the profile invalid.

For **36 ring rollers, 68 mm pitch diameter, 5 mm roller diameter and zero relief**, the cusp boundary is **0.795916 mm eccentricity**; the valid interval is strictly below it. A **5% minimum offset-factor screen** is reached at **0.778175 mm**. Below 5% the app warns of proximity to a cusp; this is a geometric screen, not a tolerance allowance, strength margin or recommended construction limit. Added profile relief reduces both boundaries. Neither passing this screen nor displaying a smooth animation establishes rated torque, bearing life or printability.

Pressure-angle axes span 0–90 degrees and efficiency axes span 0–100%. Pin-by-pin forces and Hertz pressure use discrete bars with integer pin numbers. Nonnegative force plots start at zero; signed curvature retains its sign. Undefined values and rejected study configurations leave gaps rather than becoming zeros or connected segments. Profile plots span one **parameter period** of a lobe, not equal distances along its edge.

Cycle plots include the actual calculated 360-degree endpoint of one input turn. The assembly need not repeat at that endpoint. Means and headline extrema use the longer assembly-repeat sampling described below; study force peaks explicitly sample one input turn. Efficiency sweeps include extra low-load/low-speed samples and the operating point; zero-speed efficiency remains undefined.

## Implemented calculations

| Category | Values and visualizations |
| --- | --- |
| Geometry | Analytic inward-offset cycloidal profile, derivatives, signed curvature, minimum curvature radius, exact offset-cusp condition, shortening coefficient, inner/outer profile radii, diameters, hole diameter, ligament checks on both indexed discs |
| Mass properties | Area, perimeter, volume, mass per disc and polar inertia with bore/output holes removed; Simpson integration of analytic boundary expressions |
| Kinematics | Signed ratio, input/output speeds and angles, two-disc eccentric centres and orientations, corrected output-hole indexing, relative lobe-passing frequency |
| Pressure angle | Complete-profile and loaded-contact ranges; graph over one repeated tooth; pressure angle at each nominal ring contact |
| Contact estimates | Torque-consistent equal-normal-stiffness force allocation, imposed A/B load split, ring/output contact loads, reaction vectors, signed-curvature Hertz line-contact pressure and half-width |
| Clearance backlash | Locked-input, first-order output free-play angle in degrees; both disc paths, phase graph, sampled range and isolated ring/hole scenarios |
| Energy estimates | Relative surface slip, ring/output sliding losses, equivalent eccentric-bearing loss, input seal drag, cubic speed-dependent churning loss, delivered/required power, required input torque and efficiency |
| Cycle analysis | One-input-turn plot plus means/extrema over a sufficient complete assembly repeat; input torque ripple; efficiency vs. load and speed |
| Balance estimates | Per-disc orbital force and equal/opposite-disc rocking couple; ideal net orbital force cancels |
| Exploration | Eccentricity, ring pitch diameter or roller diameter parameter sweeps; 25 configurations and downloadable data, including reasons for rejected points |

The complete assembly repeat used for averaging is `Z / gcd(Z, outputCount)` input turns. The UI exposes the averaging sample count; ordinary cycle plots show one input turn. Extrema are numerical samples, not mathematically certified global maxima. The phase grid is capped at 8,192 samples for interactive performance. Refine resolution and independently check designs near limiting geometries.

## What the estimates assume

- Rigid nominal geometry and small rotational load sharing with equal normal contact stiffness. `F_i = T * max(l_i,0) / sum(max(l_j,0)^2)` for each disc/contact family.
- The load split is a user input, not predicted from compliance.
- Ring pins do not spin; output pins rotate rigidly with the output carrier. Freely rolling rollers need their own spin, bearing and rolling-loss model.
- Friction losses use the calculated relative **surface** slip. `P_out = T_out * abs(omega_out)` and `eta = P_out / (P_out + losses)`.
- Churning is an empirical law `P = c * abs(omega_in)^3`, with `c` in **W/(rad/s)^3**. Default friction/drag values are illustrative, not measured material properties.
- Profile/output clearance changes the displayed/exported manufactured geometry. The load solver deliberately retains nominal contact geometry and explicitly warns that clearance engagement is not solved.
- Inertial force is reported separately and is excluded from the quasi-static contact and bearing-loss estimates.
- Hertz calculations assume elastic, isotropic, small-width line contact. They do not determine material allowable stress, fatigue life or rated torque. Invalid contact-radius domains return undefined values.
- Efficiency and operating input torque are undefined at zero speed. A no-load result is not a calibrated drag measurement.

**Not implemented:** the full Qi clearance-deformation-friction equilibrium solver; Li's pressure-dependent profile modification families; calibrated dynamic contact compliance; total hardware backlash or loaded transmission error; bearing catalog life; tooth-root strength; thermal equilibrium; vibration modes; lubrication regimes; manufactured fits/tolerances or a production-ready gearbox assembly. The interface states these boundaries rather than returning unsupported numbers.

### Calculated backlash in degrees

**Overview → Clearance backlash** reports the full output reversal angle with the input held fixed. It uses the entered normal profile relief and extra output radial clearance, allowing each disc to rotate through its small contact gaps and intersecting the two disc paths at the common output. It is a first-order rigid-clearance estimate, already referred to the output shaft; no division by reduction ratio is applied.

The current value follows the phase slider. The graph covers one input turn; summary extrema also include the sampled assembly repeat. Ring-only and hole-only maxima set the other clearance to zero and are separate scenarios, not additive components. The calculation register, analysis JSON and cycle CSV include the values. See [derivation, sources and limitations](docs/backlash-research.md).

Zero entered clearances produce ideal **0.000°**, not a promise of zero physical backlash. Bearing internal play, manufacturing/print errors, wear, elastic twist and motor movement are excluded. An approximation notice flags large relative gaps, larger angular movement or profile relief close to a cusp; this screen is not a certified error bound. Actual lost motion requires a locked-input torque-reversal measurement on the built gearbox.

## CAD and data interchange

| Format | Contents |
| --- | --- |
| Separate part DXFs | Four R2000 files in millimetres (`$INSUNITS=4`): Disc A with holes, Disc B with holes, ring-roller pattern and output-pin pattern; each file retains the same assembled XY origin |
| DXF ZIP bundle | The four separate DXFs plus `README.txt` with import and axial placement instructions; not a combined drawing |
| Fusion Python script | Creates four sketches in a new unsaved design: one closed periodic fitted spline per cycloid outline, exact circular bores/holes, ring rollers and output pins; explicit mm-to-cm conversion |
| SVG | Complete assembly/separated view or individual disc; explicit mm size, closed profiles and exact circles |
| OpenSCAD | Equation-evaluated, tessellated disc extrusions, both phases, ring pins and output pins; editable thickness/phase/explosion controls |
| Profile CSV | Adaptively sampled profile coordinates, parameter, tolerance and disc indexing metadata; **outline only**, no hole entities |
| Design JSON | Versioned parameters and units; strict validated import using **Open design**; existing radius-based keys remain unchanged |
| Analysis JSON | Parameters, detailed analysis, contacts, warnings, profile/cycle samples and averaging metadata |
| Cycle/study CSV | Numerical plotting and reproducibility data |

Choose **Download separate DXFs (ZIP)** in Export, or download a single named part. The files are `cycloid-disc-A.dxf`, `cycloid-disc-B.dxf`, `ring-rollers.dxf` and `output-pins.dxf`. Each disc file includes its own bore and indexed output holes; each pin file contains its complete circle pattern. Their component names are `DISC_A`, `DISC_B`, `RING_ROLLERS` and `OUTPUT_PINS`. Ring/output circles represent contact outside diameters, not unspecified bearing interiors or support shafts. There is no combined multi-part DXF download.

All four DXFs use the same assembly origin and XY axes, at input angle zero, independent of playback. **Assembly view** and **Separated view** change only the preview and its SVG download. They never move the coordinates in the separate DXF files.

The default **DXF polyline** profile tolerance is **0.001 mm**. CAD coordinates retain **six to twelve decimal places**; circles remain exact entities. The polyline is simplified within a separate error budget, and the final polygon is checked for self-intersection and hole break-through. Its segmented edges can create many extrusion faces in CAD; use the Fusion fitted-spline script when a smooth outline is needed. Decimal places, profile approximation error and physical manufacturing accuracy are different quantities. Download fresh files after updating; older downloaded files are not converted automatically.

Extract the ZIP first. In Fusion's Design workspace, use **Insert > Insert DXF**, select the **XY plane**, choose one part file, set **Millimeter**, and leave insertion offsets at zero. Repeat for each other part, creating **a separate sketch for each file**. Hide other sketches to select a disc for extrusion. Extrude A from z=0 by the disc thickness; extrude B from z=thickness+gap by the same thickness. The discs overlap in a 2D projection because they occupy different axial planes. Do not combine their profiles in one sketch.

For smooth cycloid outlines, download the **Fusion script** from Export. In Fusion's **Scripts and Add-Ins** dialog, create a Python script named `CycloidLabImport`, open its file location, replace its `.py` file with the newly downloaded file and run it. The example folders under `examples/*-fusion/CycloidLabImport/` include both a Python file and manifest for adding an existing script folder. Each cycloid is one closed periodic fitted spline through calculated points; no outline line segments are created. Circular bores, output holes and roller/pin patterns remain exact circles. The script creates a new unsaved design and checks closed sketch regions; it does not create extrusions or save files automatically. A Fusion account with an available editable document slot is required.

Spline interpolation can deviate between fit points. The script therefore evaluates Fusion's actual fitted curve, comparing samples in both directions with a denser analytic-reference polygon, including the periodic seam. It refines the fit within bounded attempt/point limits and stops with an explanation if it cannot meet the requested sampled target. The reported checked deviation includes the reference-polyline and evaluator-stroke allowances, but it is **not a certified global spline error bound**. The DXF polyline bound displayed in Export does not certify the fitted spline. The shared tolerance field controls the requested target; the script can reject settings too fine for its reference or fit-point limits.

See [the 30 November export verification](docs/export-spline-2026-11-30.md) for the separate-file audits, adaptive point selection and current native verification status. The first spline trial stalled in Fusion; the revised batching and point selection have automated coverage, but their native import/extrusion check remains pending. One closed spline avoids segmented side faces; it does not guarantee a short fit time for every geometry.

The A/B selector affects only individual-disc SVG and profile CSV downloads. Named DXF downloads and the Fusion script identify their own parts. The base contour is the same, but **disc B's local hole pattern is indexed by `+pi/Z`**, while its body orientation is `-pi/Z` relative to A. Separate DXFs and the script apply both transformations automatically, preserving the common output-hole pattern in assembled coordinates.

Diameter presentation is a UI conversion only. Saved designs, browser storage, analysis parameters and numerical equations retain the existing radius schema, so previous design files keep their dimensions. Study CSV labels and sweep values use displayed diameters where applicable; its parameter metadata explicitly identifies the internal radius schema. Local curvature remains a **radius**, because that is the quantity used by the curvature/contact equations.

The adaptive **polyline** sampler uses a conservative local second-derivative bound with `error <= M * delta_t^2 / 8`, plus interior sample checks. Bounded simplification adds its own chord-to-source-polyline error; the sum must remain within the requested tolerance. This bound concerns the polygon's approximation to the analytic curve; it is neither a fitted-spline bound nor a machining accuracy claim. Import DXF in millimetres, verify the displayed outside/hole diameters, and extrude by the chosen disc thickness.

DXF/SVG profile polylines are not exact analytic CAD curves. OpenSCAD is a geometric assembly, not STEP/BREP, and its circular features are tessellated. Changing profile geometry in an exported SCAD file invalidates its original profile error bound; regenerate it from the simulator. Bearing interiors/supports in the 3D viewport are illustrative and are not included as specified manufacturing parts.

## Research provenance

All three supplied papers were read. Critical equations were also inspected from rendered pages. Their full text and PDF files are not included in release packages.

- Qi et al., *Design principle and numerical analysis for cycloidal drive considering clearance, deformation, and friction*, Alexandria Engineering Journal 91 (2024), 403-418. [DOI](https://doi.org/10.1016/j.aej.2024.01.077).
- Dion et al., *Theoretical and Experimental Study for An Improved Cycloid Drive Model*, Journal of Applied Mechanics 87 (2020). [DOI](https://doi.org/10.1115/1.4044456).
- Li et al., *A New Tooth Profile Modification Method of Cycloidal Gears in Precision Reducers for Robots*, Applied Sciences 10 (2020), 1266. [DOI](https://doi.org/10.3390/app10041266).

See [research notes](docs/research-notes.md) for page/equation references, apparent printed-equation inconsistencies, and the unresolved difference between the pressure-angle minimum reported by Li (42.24 degrees) and the derivative-consistent calculation (approximately 41.84247 degrees). The implementation is not tuned to force agreement with that number.

The supplied woodenCariper Fusion script is retained unchanged in its original folder and reviewed in [the Fusion audit](docs/fusion-review.md). It also uses fitted splines, but provides no specified approximation check. Cycloid Lab's native exporter uses its own calculated geometry and phase indexing, with a separate sampled fit check inside Fusion; it does not claim an exact analytic spline. The existing upstream script retains its MIT license.

The [Me Virtuoso simulator](https://mevirtuoso.com/cycloidal-drive/) and [Robrotics](https://robrotics.web.app/) informed the interaction goals. The specific Robrotics gearmaker link is a strain-wave/harmonic-drive tool; its two wave lobes are not the two eccentric phases modeled here.

## Verification and release status

- TypeScript production build and automated numerical/export tests pass.
- Independent DXF audit checks raw document structure before parsing, units, closed contours, per-file part isolation, phase indexing and pin contact positions. Run `scripts/validate-dxf.py` to generate `output/fusion-export-validation.json` (optional development dependency: `ezdxf`; generated reports are not committed).
- Independent velocity/moment checks confirm output slip and ideal input torque identities; see the validation report.
- Numerical convergence is checked by refining the input-phase resolution. This verifies implementation consistency, not physical agreement with an experiment.
- On 2026-11-27, all 68 automated tests, the static application render check and TypeScript/production build pass. Isolated DOM tests exercise save/load/update/shortlist/undo, hole sizing and the download buttons. All 12 help diagrams were rendered and visually inspected. These checks are not live-browser or WebGL tests.
- Historical result, 27 November: the previous combined-DXF audit passed seven cases with zero parser errors or repairs and a largest sampled ring-contact polygon deviation of 0.000548239 mm. These results do not certify the revised separate-file export or a fitted spline; use the current validation report for the latest writer.
- Historical result, 27 November: after removing an unsupported root-component name assignment, the previous **segmented-line** native script created both disc sketches and both pin patterns for a 46-ring-roller / 6-output-pin reference case. That implementation is superseded by the fitted-spline script and is not a successful native test of it. The 12 November normalized DXF preview is also historical. See [the previous native import recheck](docs/export-recheck-2026-11-27.md#root-component-name-failure). Native import and extrusion of the new fitted-spline script still require separate verification.
- Pressure-angle minima now use local refinement instead of selecting a sampled grid point. Four independent numerical cases agree within the tolerances recorded in [the precision audit](docs/precision-audit.md). Force and Hertz peaks remain sampled, and efficiency remains an uncalibrated loss estimate; three displayed decimals do not establish three-decimal physical accuracy.

Before using results in a thesis, independently reproduce the equations, verify convergence for the design domain, calibrate friction/compliance, and compare measured input/output torque and speed. The code and model assumptions are open for that work.

Run `npm run export:example` to generate the compact and 36-pin examples. Their four separate DXFs and import instructions are under `examples/compact-dxf/` and `examples/reference-36-pin-dxf/`, with ZIP bundles alongside. Assembly/separated SVGs remain visual references. The two `*-fusion/CycloidLabImport/` folders contain fitted-spline Python scripts and manifests; older combined DXFs elsewhere are legacy artifacts and should not be used for this workflow. The folder also includes design JSON, individual SVGs and an OpenSCAD geometric assembly. DXF examples use **0.001 mm polyline tolerance**; native scripts use the corresponding sampled fit target. `reference-36-pin-design.json` records the reference dimensions: 68 mm ring pitch diameter, 5 mm rollers, 0.75 mm eccentricity, 44 mm output pitch diameter, 21 mm bore, 5 mm disc thickness and 1 mm gap. Examples do not read your browser's current design and are not manufacturing-approved parts.

## Project structure

```text
src/model.ts          Pure numerical model and validation
src/model.test.ts     Geometry, kinematics, mechanics and convergence tests
src/export.ts         Tolerance-bounded CAD and data exports
src/fusionScript.ts   Closed fitted-spline Fusion script and sampled fit checks
src/export.test.ts    Export bounds, independent checks and schema tests
src/App.tsx           Parameters, analysis pages and source/equation register
src/Viewport.tsx      Interactive 2D mechanism
src/View3D.tsx        Three.js assembly and exploded view
src/Chart.tsx         Responsive plots with inspection cursors
src/chartMath.ts      Plot domains, ticks and gaps for undefined data
src/InfoButton.tsx    Accessible explanations for controls and results
src/parameterMeta.ts  Diameter presentation and input explanations
src/helpContent.ts    Result and graph explanations
docs/                 Research, derivations and verification records
scripts/              Reproducible numerical/static checks
```

New application code is provided under the MIT license. Third-party dependencies, papers and the original Fusion script retain their respective licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
