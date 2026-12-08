/** Public, static guide content. Equations use the conventions in docs/model.md. */
export interface SiteGuide {
  slug: string;
  title: string;
  description: string;
  heading: string;
  lead: string;
  sections: Array<{ heading: string; html: string }>;
}

export const SITE_GUIDES: SiteGuide[] = [
  {
    slug: 'eccentricity-limits',
    title: 'Cycloidal Drive Eccentricity Limits and Undercut | Cycloid Lab',
    description: 'Understand cycloidal eccentricity, the finite-roller cusp limit, and a worked 36-pin example with a 68 mm pitch diameter and 5 mm rollers.',
    heading: 'How much eccentricity can a cycloidal drive use?',
    lead: 'Eccentricity is the distance between the input-shaft axis and a cycloid disc’s centre. Its permitted value depends on roller count, pitch diameter, roller diameter and profile relief. There is no single eccentricity limit for every cycloidal gearbox.',
    sections: [
      {
        heading: 'The first limit is necessary, but not sufficient',
        html: `<p>Let <var>N</var> be the number of fixed ring rollers, <var>R</var> their pitch-circle radius, <var>r</var> the roller radius, and <var>e</var> the eccentricity. Lengths here are in millimetres. The simulator displays circle sizes as diameters, so a 68 mm ring pitch diameter means <var>R</var> = 34 mm.</p>
<pre><code>Z = N − 1
λ = N e / R
0 &lt; λ &lt; 1  →  e &lt; R / N</code></pre>
<p>This keeps the generating curve on its regular curtate branch. A real roller has a finite radius: offsetting the generating curve inward to form the disc can introduce a cusp before <var>e</var> reaches <var>R</var>/<var>N</var>.</p>`,
      },
      {
        heading: 'The roller-offset check',
        html: `<p>With uniform normal relief <var>c</var>, the profile uses an inward offset of <var>r</var> + <var>c</var>. Positive relief removes disc material while the physical roller stays the same size. For the counterclockwise generating curve used here, signed curvature <var>κ</var><sub>b</sub> is positive on convex portions.</p>
<pre><code>s² = R² + N²e² − 2RNe cos((N−1)t)
κ_b = [R² + N³e² − RNe(N+1)cos((N−1)t)] / s³
offset factor = 1 − (r + c) κ_b</code></pre>
<p>The factor must remain positive over the entire profile. Zero marks a cusp; a negative region means local foldover of this offset construction. Cycloid Lab checks the analytic curvature extrema, including interior stationary points, rather than trusting a coarse plotted curve.</p>`,
      },
      {
        heading: 'Worked example: 36 rollers and a 68 mm pitch diameter',
        html: `<p>For <var>N</var> = 36, <var>R</var> = 34 mm, <var>r</var> = 2.5 mm and zero relief, the simple limit is 0.944444 mm. The finite-roller cusp boundary is lower: approximately <strong>0.795916 mm</strong>. Values must stay below that boundary.</p>
<table><caption>Current model results for this geometry</caption><thead><tr><th scope="col">Eccentricity</th><th scope="col">Minimum offset factor</th><th scope="col">Interpretation</th></tr></thead><tbody><tr><td>0.750 mm</td><td>0.114247</td><td>Passes the local cusp check</td></tr><tr><td>0.790 mm</td><td>0.017669</td><td>Positive, but close to the boundary</td></tr><tr><td>0.850 mm</td><td>−0.235011</td><td>Offset profile folds; rejected</td></tr></tbody></table>
<p>The simulator’s 5% minimum-offset-factor advisory corresponds to <var>e</var> ≤ 0.778175 mm for these dimensions. This is a geometric margin, not a material safety factor or a guarantee that a printed part will fit.</p>`,
      },
      {
        heading: 'What changes when you adjust the dimensions?',
        html: `<p>Near this boundary, reducing eccentricity, reducing roller diameter or increasing ring pitch diameter can restore a regular profile. Adding normal relief consumes offset margin. Recalculate after every change: the dimensions interact.</p>
<p>Increasing eccentricity also increases the required output-hole diameter and the eccentric orbit. In this example, changing <var>e</var> from 0.750 to 0.790 mm lowers the minimum profile pressure angle from 34.673957° to 30.253335°, but makes the sharpest convex region much tighter. A lower pressure-angle minimum alone does not make the complete design better.</p>
<p>Check <a href="../pressure-angle/">pressure angle and torque leverage</a>, roller spacing, hole ligaments, fit, material behaviour and support loads. Different simulators can disagree because they enforce different conditions; a permitted animation is not proof of manufacturability. The underlying normal-offset geometry is discussed by <a href="https://doi.org/10.1016/j.aej.2024.01.077">Qi et al. (2024)</a> and <a href="https://doi.org/10.3390/app10041266">Li et al. (2020)</a>. See the <a href="../validation/">implementation and validation scope</a> before using the results for hardware.</p>`,
      },
    ],
  },
  {
    slug: 'pressure-angle',
    title: 'Cycloidal Gear Pressure Angle: Meaning and Calculation | Cycloid Lab',
    description: 'Learn what cycloidal profile pressure angle measures, why the range reaches 90 degrees, and how to interpret torque leverage and loaded-contact graphs.',
    heading: 'What does cycloidal gear pressure angle mean?',
    lead: 'The pressure angle describes how effectively a contact’s normal force contributes to disc rotation. In Cycloid Lab, it is measured against the rotational tangent about the disc centre. Its whole-profile maximum is not a standalone pass/fail test.',
    sections: [
      {
        heading: 'State the reference direction before comparing numbers',
        html: `<p>Let <var>q</var> be a profile point measured from the disc centre, <var>n</var> its unit contact normal, and <var>J</var> a 90° counterclockwise rotation. The direction <var>Jq</var>/|<var>q</var>| is tangent to a circle about the disc centre.</p>
<pre><code>J[x, y] = [−y, x]
α = acos(|n · Jq / |q||)</code></pre>
<p>The reported angle <var>α</var> is in degrees, between 0° and 90°. This reference is not the tangent to the cycloid profile itself, and it is not the complete surface-velocity direction in the stationary frame. Comparing outputs from two tools is meaningful only when their definitions, geometry and clearance conventions match.</p>`,
      },
      {
        heading: 'A smaller angle gives more torque leverage at that point',
        html: `<p>For normal force magnitude <var>F</var>, the tangential component and torque-arm magnitude under this definition are:</p>
<pre><code>F_t = F cos(α)
ℓ = |q × n| = |q| cos(α)
|T_contact| = F ℓ</code></pre>
<p>With force in newtons and <var>ℓ</var> in millimetres, the torque is in N·mm; divide by 1,000 for N·m. At 60°, half the normal force acts in the disc-centred tangential direction. At 90°, the ideal torque arm is zero. Direction and the active flank still matter when summing signed torques.</p>
<p>Lower pressure angle is favourable for local torque transmission when other quantities are held fixed. It does not determine total load capacity: curvature, contact width, load sharing, bearing supports and material properties also matter.</p>`,
      },
      {
        heading: 'Why a healthy-looking profile can still reach 90°',
        html: `<p>The ideal tip and root include positions where the normal is radial relative to the disc centre. These positions have 90° pressure angle and zero ideal torque leverage. Their presence in the complete geometric range does not establish self-locking or failure.</p>
<p>For 36 ring rollers, a 68 mm ring pitch diameter, 5 mm roller diameter, 0.750 mm eccentricity and zero profile relief, the implemented geometry gives <strong>34.673957°–90°</strong>. The one-lobe graph spans a profile parameter interval of 360°/35 ≈ 10.285714°. That horizontal coordinate is the profile parameter, not the input-shaft angle.</p>
<p>The loaded-contact range selects contacts carrying positive force in the stated load-allocation model. It can still include nearly radial contacts carrying very small loads. Inspect the force distribution alongside the angle; a wide loaded range does not reveal how much torque each contact contributes.</p>`,
      },
      {
        heading: 'Use the graph with the model’s other checks',
        html: `<p>Compare angle traces only after checking <a href="../eccentricity-limits/">eccentricity and profile regularity</a>. Then inspect normal force, signed curvature and estimated Hertz pressure at the same contacts. Increasing eccentricity may improve the minimum angle while moving the roller-offset profile closer to a cusp.</p>
<p>The angle convention follows the disc-centred interpretation described in <a href="https://doi.org/10.3390/app10041266">Li et al. (2020), Section 2</a>. For that paper’s reference geometry, the derivative-consistent implementation gives approximately 41.842473° minimum, while the paper reports 42.24°. That discrepancy remains documented; the code does not force agreement.</p>
<p>The force model assumes nominal zero-clearance contacts and an imposed split of torque between the two discs. It does not solve a loaded contact search with deformation. Neither the pressure-angle range nor the displayed motoring efficiency establishes practical backdrivability; motor drag, bearings, fits and reverse-motion losses need separate evaluation. Read the <a href="../validation/">validation guide</a> for the full scope.</p>`,
      },
    ],
  },
  {
    slug: 'fusion-export',
    title: 'Export Cycloidal Gear Profiles to Fusion: DXF and Splines | Cycloid Lab',
    description: 'Export separate cycloid discs, ring rollers and output pins to Fusion. Understand millimetre units, output-hole sizing, smooth splines and CAD tolerance.',
    heading: 'How to export a cycloidal profile to Fusion',
    lead: 'Cycloid Lab provides four separate DXF drawings and a native Fusion Python script. Both routes use one closed, smooth cubic spline per cycloid outline and exact circles for the holes and pins. Both routes preserve the two-phase geometry.',
    sections: [
      {
        heading: 'Import each DXF into its own sketch',
        html: `<p>In the simulator’s Export tab, choose <strong>Download separate DXFs (ZIP)</strong>. The archive contains <code>cycloid-disc-A.dxf</code>, <code>cycloid-disc-B.dxf</code>, <code>ring-rollers.dxf</code>, <code>output-pins.dxf</code> and import instructions. Individual part downloads are also available.</p>
<ol><li>Extract the ZIP and create a new Fusion design.</li><li>Insert each DXF into a separate sketch, using millimetres and zero insertion offsets.</li><li>Check one known diameter and inspect the expected closed regions before extrusion.</li><li>Extrude the discs to the selected thickness and place them at the required axial separation. A 2D drawing does not define those axial placements automatically.</li></ol>
<p>Each disc drawing includes its central bore and output holes. The other drawings show the outside contact circles of ring rollers and output pins; bearing bores, race details, retaining features and support shafts require separate CAD design. Each DXF disc outline is a single closed SPLINE entity. Keep it as a spline when importing: exploding it into line segments recreates the many-face extrusion problem.</p>`,
      },
      {
        heading: 'Size output holes for eccentric motion',
        html: `<p>An output hole must accommodate both the roller and its relative eccentric orbit. Let <var>d</var><sub>roller</sub> be the output roller’s outside diameter, <var>e</var> the eccentricity and <var>c</var><sub>o</sub> the additional radial clearance:</p>
<pre><code>d_hole = d_roller + 2e + 2c_o</code></pre>
<p>A 5.000 mm roller with <var>e</var> = 0.750 mm requires a nominal 6.500 mm hole at zero extra clearance. Adding 0.050 mm of radial clearance gives 6.600 mm. The required 1.500 mm diameter difference at zero extra clearance is motion allowance, not manufacturing tolerance.</p>
<p>Disc B has its own profile and hole indexing. Keep the supplied A/B geometry: simply rotating an arbitrary copy by 180° is not a general substitute for the two-disc construction. The ideal output pin-hole geometry is discussed by <a href="https://doi.org/10.1016/j.aej.2024.01.077">Qi et al. (2024)</a>.</p>`,
      },
      {
        heading: 'Use the native script for automatic sketch setup',
        html: `<p>Choose <strong>Download Fusion script</strong>. In Fusion, open Utilities → Scripts and Add-Ins, create a NEW Python script named <code>CycloidLabSmoothImport</code>, and replace its generated Python file with the downloaded file. Run the new entry with an editable document slot available. A website update does not replace the old local script. A progress message mentioning fit points or attempts identifies the obsolete importer.</p>
<p>The script creates a new unsaved design with four sketches. It imports the same cubic NURBS control geometry as the DXFs directly as a fixed spline, avoiding a large editable fit-point solve. Bores, output holes and roller patterns use circles. Millimetres are converted to Fusion's internal centimetres. To change the fixed outline, edit the simulator parameters and regenerate. See Autodesk's <a href="https://autodeskfusion360.github.io/FusionAPIReference/Fusion_API_Documentation/files/SketchFixedSplines_addByNurbsCurve.htm">fixed-spline API</a>.</p>
<p>The script checks the native curve against the exported spline and verifies the expected closed sketch regions before reporting success. Adaptive knot spacing reduces the sharper 46-pin test profiles from 12,378 to 2,433 control points at the same 0.001 mm tolerance. Native Fusion import/extrusion testing of this adaptive revision is pending; the earlier uniform-spline test is historical evidence only. <a href="https://github.com/agnaybakshi/cycloid-lab/blob/main/docs/adaptive-cad-performance-2026-12-08.md">Read the current validation status</a>.</p>`,
      },
      {
        heading: 'Decimal places and profile tolerance are different',
        html: `<p>The default requested profile tolerance is 0.001 mm, and exported coordinates retain more than three decimal places. Both CAD routes share a continuous profile-deviation bound calculated using analytic derivatives. The Fusion script also checks that native import preserved the supplied curve. SVG and OpenSCAD remain segmented approximations.</p>
<p>Keep four questions separate: how many coordinate digits are stored, how closely the exported curve follows the calculated profile, how well the part is manufactured, and whether the engineering model represents the hardware. A finely sampled drawing cannot establish printer accuracy or gearbox load capacity.</p>
<p>Inspect units, closed regions, A/B indexing and axial placement in CAD before making parts. See <a href="../validation/">model and export validation</a>, or return to the <a href="../">simulator and generator</a>.</p>`,
      },
    ],
  },
  {
    slug: 'validation',
    title: 'Cycloid Lab Equations, Research Sources and Validation',
    description: 'Review Cycloid Lab’s equations, two-disc assumptions, research references, numerical checks, CAD export status and limits of the engineering estimates.',
    heading: 'Equations, research sources and validation',
    lead: 'Cycloid Lab is an open-source research prototype maintained by Agnay Bakshi. It combines nominal cycloidal geometry and ideal two-phase kinematics with explicitly limited engineering estimates. Numerical consistency is separate from physical validation.',
    sections: [
      {
        heading: 'Architecture, units and ideal motion',
        html: `<p>The simulator always uses two parallel cycloidal discs, one fixed ring and one reduction stage. The eccentric phases differ by 180°. With <var>N</var> ring rollers and <var>Z</var> = <var>N</var> − 1 disc lobes, the ideal speed relation is:</p>
<pre><code>ω_out = −ω_in / Z
i = ω_in / ω_out = −Z</code></pre>
<p>For 36 ring rollers and 600 rpm input, <var>Z</var> = 35 and the ideal output speed is −17.142857 rpm. The negative sign means opposite rotation. Two discs do not square the reduction ratio; they are parallel phases of the same stage.</p>
<p>Geometry uses millimetres, forces newtons, torque N·m and elastic modulus/contact pressure MPa. The GUI uses diameters for circle-size inputs; stored design JSON retains radius-valued parameter names. Eccentricity, thickness, gaps and one-sided clearances remain distances.</p>`,
      },
      {
        heading: 'Nominal profile and reproducible checks',
        html: `<p>In disc coordinates, define <var>u</var>(<var>t</var>) = [cos <var>t</var>, sin <var>t</var>], with <var>R</var> the ring pitch radius, <var>r</var> the ring roller radius, <var>e</var> eccentricity and <var>c</var> uniform normal relief:</p>
<pre><code>b(t) = R u(t) − e u(Nt)
a(t) = R u(t) − N e u(Nt)
n(t) = a(t) / |a(t)|
q(t) = b(t) − (r + c) n(t)</code></pre>
<p>The implementation differentiates this profile analytically for normals and curvature. Automated checks exercise repeated-lobe symmetry, ring contact geometry through the input cycle, both discs’ output-hole indexing, dimensional scaling, torque and power balance, and export geometry. Separate numerical audits refine pressure-angle minima and compare area/perimeter integration resolutions.</p>
<p>Review the <a href="https://github.com/agnaybakshi/cycloid-lab/blob/main/docs/model.md">model equations</a>, <a href="https://github.com/agnaybakshi/cycloid-lab/blob/main/docs/precision-audit.md">precision audit</a> and <a href="https://github.com/agnaybakshi/cycloid-lab/actions">current automated checks</a>. Displaying three decimals is not evidence that every predicted peak or physical quantity is accurate to three decimals.</p>`,
      },
      {
        heading: 'Engineering estimates and their limits',
        html: `<p>Contact forces use a nominal equal-stiffness load-allocation approximation with a specified A/B torque split. Hertz pressure uses elastic, isotropic line contact. These models omit a coupled solution of actual gaps, deformation, friction and support motion.</p>
<p>Efficiency comes from specified contact-friction, bearing, seal and churning losses. The contact velocity model uses stationary ring pins and output pins fixed to the carrier; freely rotating bearing races require calibrated losses or a different rolling model. The first-order clearance backlash estimate does not include every source of hardware lost motion.</p>
<p>The application does not establish rated torque, bearing life, fatigue, thermal equilibrium, motor-dependent backdrivability or experimental efficiency. Its two-disc balance calculation also does not mean zero bearing load or zero rocking couple. For native CAD test evidence and supported export formats, see the <a href="../fusion-export/">export guide</a>.</p>`,
      },
      {
        heading: 'Research references and authorship',
        html: `<ul><li><a href="https://doi.org/10.1016/j.aej.2024.01.077">Qi et al. (2024), Design principle and numerical analysis for cycloidal drive considering clearance, deformation, and friction.</a> Geometry and contact-method reference; its main boundary conditions differ from this fixed-ring implementation.</li><li><a href="https://doi.org/10.1115/1.4044456">Dion et al. (2020), Theoretical and Experimental Study for An Improved Cycloid Drive Model.</a> Kinematics, load sharing and calibrated modelling reference. Its experimental results are not transferred to arbitrary designs.</li><li><a href="https://doi.org/10.3390/app10041266">Li et al. (2020), A New Tooth Profile Modification Method of Cycloidal Gears in Precision Reducers for Robots.</a> Pressure-angle and profile-modification reference. The implementation’s unresolved reference-angle discrepancy is explained in the <a href="../pressure-angle/">pressure-angle guide</a>.</li></ul>
<p>Project maintainer: <a href="https://github.com/agnaybakshi">Agnay Bakshi</a>. Source code, the MIT licence and issue reporting are available in the <a href="https://github.com/agnaybakshi/cycloid-lab">public repository</a>. The <a href="https://github.com/agnaybakshi/cycloid-lab/blob/main/docs/research-notes.md">research notes</a> record conventions and paper-specific discrepancies. These references identify the research basis; they are not endorsements or evidence that the complete paper models were reproduced.</p>`,
      },
    ],
  },
];
