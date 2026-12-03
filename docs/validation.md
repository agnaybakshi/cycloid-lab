# Numerical validation record

Protocol version: **1.0.0**. Application version at this audit: **0.1.0**. Documentation date: **2026-11-09**.

This is an internal numerical verification and regression record. It does not establish experimental efficiency, gearbox load capacity, fatigue life or manufacturing acceptance. The distinction between analytical geometry and the reduced force/loss model is described in [model.md](model.md); source-paper issues are recorded in [research-notes.md](research-notes.md).

## Reproduce

From the project root after installing the package dependencies:

```sh
npm test
npx tsx scripts/validate-model.ts
```

The second command independently runs every `src/*.test.ts` file, checks the numerical fixtures and invariants below, then writes [`output/validation.json`](../output/validation.json). It exits unsuccessfully if a test or audit check fails. The JSON includes the execution timestamp, Node version, complete input parameters, source-file SHA-256 hashes, test output, tolerances, measured residuals, convergence results and known limitations. Runtime and timestamp are expected to change between runs; physical results should remain within the recorded tolerances.

At creation of this record, **20 automated tests and 20 numerical audit checks passed**. The script discovers the test files and obtains the current count from the test runner, so the generated record remains useful when tests are added. Tests cover geometry, phase indexing, dimensional scaling, nominal force/power balances, pressure conventions, Hertz contact, invalid input and exported profiles/projects.

## Default case

The complete input object is in the JSON report. Principal geometry: 21 ring pins, 20 lobes, 45 mm pitch radius, 3 mm ring-roller radius, 1.3 mm eccentricity, two 6 mm discs separated by 1 mm, six output pins of 4 mm radius on a 25 mm distribution radius, 8 mm central bore radius, and zero geometric clearance.

Operating inputs: 600 rpm input speed and 30 Nm output load; equal disc load share. Material values: E=210,000 MPa, Poisson ratio 0.3 for both contact materials, density 7,850 kg/m³. Loss coefficients: ring and output friction 0.03, bearing effective friction 0.002 with effective radius 8 mm, seal torque 0.015 Nm and churning coefficient 0.000001 W/(rad/s)³. These are demonstration assumptions, not identified values for the user's device.

| Quantity | Numerical result | Meaning |
|---|---:|---|
| Signed speed ratio | -20 | Fixed ring; opposite output rotation |
| Output speed | -30 rpm | Ideal kinematics |
| Output power | 94.247779608 W | 30 Nm multiplied by output angular-speed magnitude |
| Mean input power | 106.946268915 W | Output power plus modeled losses |
| Mean input torque | 1.702102734 Nm | Motoring magnitude, calculated from mean input power |
| Mean efficiency | 0.881262905 | **88.126290% model estimate**, not a measurement |
| Ring-contact loss | 5.815395783 W | Nominal normal force and nonspinning-pin sliding |
| Output-contact loss | 3.931197755 W | Nominal circular pin/hole contact |
| Eccentric-bearing loss | 1.761367760 W | Effective friction coefficient times static reaction and relative speed |
| Seal loss | 0.942477796 W | Constant seal drag torque times input speed |
| Churning loss | 0.248050213 W | Explicit empirical cubic-speed term |
| Total mean loss | 12.698489307 W | Sum of the five named loss terms |
| Profile pressure-angle range | 51.560393–90° | Normal versus rotational tangent about disc center |
| Net area of each disc | 4,842.682362 mm² | Outer area minus bore and output holes |
| Mass of each disc | 0.228090339 kg | Uniform material assumption |
| Polar inertia about disc center | 0.000217073575 kg m² | Includes subtraction of holes |

The mean quantities above use 3,600 phase samples over a sufficient complete-assembly period of ten input revolutions. The standard GUI analysis uses 1,200 samples over that same period, while its phase plot retains one input turn.

Contact families must not be conflated: an independent shifted-grid audit gives approximately **559.581 MPa peak ring-contact Hertz pressure**, **387.487 MPa peak output-contact Hertz pressure**, **110.080 N peak ring force** and **400.000 N peak output force**. The exported combined peak is the maximum over both contact families. A larger pin force need not imply a larger Hertz pressure because equivalent curvature differs.

## Independent invariants

The audit checks every nominal ring contact for both eccentric phases at 137 shifted input angles for N=7,10,21,40. Representative maximum absolute residuals from this run:

| Invariant | Measured residual | Acceptance tolerance |
|---|---:|---:|
| Ring roller/contact tangency | 4.02×10⁻¹⁴ mm | 10⁻¹⁰ mm |
| Unit normal/tangent orthogonality | 4.86×10⁻¹⁶ | 10⁻¹⁰ |
| Disc torque balance | 8.88×10⁻¹⁵ Nm | 10⁻¹⁰ Nm |
| Profile closure | 1.01×10⁻¹³ mm | 10⁻¹⁰ mm |
| Z-fold rotational symmetry | 4.62×10⁻¹⁴ mm | 10⁻¹⁰ mm |
| Power balance | 2.84×10⁻¹⁴ W | 10⁻¹⁰ W |
| Opposite eccentric centers | 4.11×10⁻¹⁵ mm | 10⁻¹⁰ mm |
| Shared output-carrier hole indexing | 2.71×10⁻¹⁴ mm | 10⁻¹⁰ mm |

Doubling every geometric length gives area ×4, mass ×8 and polar inertia ×32; at fixed imposed torque the contact forces halve. Setting every friction/drag coefficient to zero gives efficiency 1 and input torque 1.5 Nm. Zero speed produces undefined power efficiency/input operating torque, represented as `null`, instead of a fabricated efficiency.

These identities test implementation consistency. The imposed force-sharing law and the power-loss accounting are assumptions even when their residuals are near machine precision.

## Convergence and sampling

| Phase density setting | Full-period samples | Mean efficiency | Mean loss |
|---|---:|---:|---:|
| 120 samples per input turn | 1,200 | 0.881263131472 | 12.698461806 W |
| 360 samples per input turn | 3,600 | 0.881262904858 | 12.698489307 W |
| Independent shifted prime grid | 4,093 | Derived from loss | 12.698495597 W |

The 120→360 relative mean-loss change is **2.17×10⁻⁶**. The shifted prime grid differs from the 360-density result by **4.95×10⁻⁷ relative**. The latter uses a different number and placement of samples to expose commensurate-grid aliasing.

The profile integrator uses composite Simpson quadrature with 1,024 panels over one lobe, multiplied by the lobe count. Independent 256/1,024/4,096-panel evaluations agree to less than 10⁻⁷ mm² in gross area and 10⁻⁷ mm in perimeter for the default case. This does not certify equivalent accuracy arbitrarily close to a singular geometry.

Global extrema are sampled extrema. The full-period analysis is capped at 8,192 samples to bound work; high tooth counts or parameter combinations commensurate with the phase grid require refinement and shifted-grid comparison. A smooth graph or small default-case convergence error does not prove accuracy for every parameter set.

## Published pressure-angle discrepancy

Li et al., *A New Tooth Profile Modification Method of Cycloidal Gears in Precision Reducers for Robots* (2020), Table 1 and Eq.(5), use N=40, Z=39, R=82 mm, r=3.5 mm and e=1.5 mm. The paper reports a minimum pressure angle of **42.24°**. The analytical envelope geometry with its derivative-consistent normal and the declared pressure-angle definition gives **41.842473186°**.

The calculation samples 100,001 points over a half lobe. Its minimum occurs near normalized lobe phase **42.2388°**, which is a parameter angle rather than the pressure angle itself. The printed normal/sign conventions and reported value remain unresolved; the program was not tuned to reproduce 42.24°. See the source-equation audit for the distinction between a reproducible equation calculation and an unreproduced published benchmark.

## What remains unvalidated

- Actual phase load sharing, clearance take-up and elastic load redistribution.
- Friction coefficients, freely spinning roller behavior, lubrication, seals and bearing drag for a manufactured reducer.
- Dynamic contact forces, backlash, transmission error, torsional stiffness and noise.
- Finite-width contact, plasticity, material/process allowables, shaft/pin/housing strength and fatigue.
- Temperature equilibrium, continuous torque rating and bearing life.
- A manufactured part's dimensional conformity after a CAD importer or meshing kernel processes an export.

The supplied papers motivate and bound this implementation; the complete CDFM model of Qi or calibrated nonlinear dynamic model of Dion has not been implemented or experimentally reproduced.
