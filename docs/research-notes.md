# Research basis and equation audit

This memo records a complete read of the three user-supplied papers for the two-disc cycloidal-drive simulator. PDF page numbers below count the first page of each supplied file. For Dion, the HAL cover is PDF page 1, so PDF pages are one greater than the article's printed pages. Equations and figures on Li pp.4,5,8; Qi pp.4,5; and Dion pp.8,11 were also rendered and visually inspected. The PDFs and extracted full text are research inputs, not material to redistribute with an open-source application.

## Sources

1. **Qi, L.; Yang, D.; Cao, B.; Li, Z.; Liu, H. (2024)**, *Design principle and numerical analysis for cycloidal drive considering clearance, deformation, and friction*, Alexandria Engineering Journal 91, 403-418. DOI: https://doi.org/10.1016/j.aej.2024.01.077. Supplied as `cycloidal drive design.pdf`, 16 PDF pages. Primary basis for geometry, signed curvature, contact compliance, clearance and friction interactions, and the limits of quasi-static prediction.
2. **Dion, J.-L. et al. (2020)**, *Theoretical and Experimental Study for An Improved Cycloid Drive Model*, Journal of Applied Mechanics 87(1). DOI: https://doi.org/10.1115/1.4044456; author manuscript https://hal.science/hal-03182247v1. Supplied as `Dion2020.pdf`, 14 PDF pages including HAL cover. Primary basis for conventional fixed-ring kinematics, two-disc load sharing assumptions, rigid versus nonlinear dynamic modeling, and experimentally calibrated efficiency.
3. **Li, T.; An, X.; Deng, X.; Li, J.; Li, Y. (2020)**, *A New Tooth Profile Modification Method of Cycloidal Gears in Precision Reducers for Robots*, Applied Sciences 10, 1266. DOI: https://doi.org/10.3390/app10041266. Supplied as `new tooth profile for cycloidal drives in robots..pdf`, 16 PDF pages. Primary basis for the definition of profile pressure angle, normal-direction profile relief, no-load tooth contact analysis, transmission error, and reversal backlash.

## Scope and conventions

The simulator is a **single-stage, fixed-ring, two-disc cycloidal reducer**. Two discs are parallel phases of one reduction stage, not two reduction stages. Eccentric phases differ by exactly pi radians. Let N be the ring-roller count, Z=N-1 the disc lobe count, R the roller-center distribution radius, r the roller radius, e the eccentricity, and L the effective contact width of one disc. Positive planar angles are counterclockwise. Geometric calculations use mm; forces N; elastic moduli and contact pressures MPa=N/mm^2; torque calculations must explicitly convert Nm to Nmm. Angular velocities for power use rad/s and distances for velocities/power use metres.

Dion Eq.(1)/(3), PDF pp.3/6, and Qi Eq.(2), PDF p.2, give the signed fixed-ring ratio:

`i = omega_in / omega_out = -Z`, so `omega_out = -omega_in/Z`.

Qi primarily analyzes **configuration B**, in which the output-pin carrier is fixed and the ring rotates, giving ratio +N (Eq.3). Its later torque and efficiency expressions cannot be copied verbatim into a conventional fixed-ring model. Its geometry and contact methodology remain relevant after changing the boundary conditions.

## Exact nominal profile in a consistent coordinate system

The following is a vector re-expression of Qi Eqs.(6)-(7), PDF p.4, and Li Eq.(2), PDF p.4, after selecting x=cos(t), y=sin(t). This avoids branch-sensitive inverse tangents.

```
u(t) = [cos(t), sin(t)]
J[x,y] = [-y,x]
Z = N - 1
q(t) = R*u(t) - e*u(N*t)                 # roller-center locus in disc frame
a(t) = R*u(t) - e*N*u(N*t)
s(t) = |a(t)|
n(t) = a(t)/s(t)                         # outward profile normal, regular branch
p(t) = q(t) - r*n(t)                     # nominal cycloidal profile
k = e*N/R
s(t) = R*sqrt(1+k*k-2*k*cos(Z*t))
```

For the ordinary curtate profile require `0 < k < 1`. The inward offset must also remain regular; k<1 alone is not a complete undercut/interference check. Uniform normal relief c has profile `p_c(t)=q(t)-(r+c)*n(t)`. This enlarges the generating roller while the physical ring roller stays radius r. It is not equivalent to changing physical ring-roller diameter.

Analytic derivatives provide an independent normal/tangent check:

```
q' = J*a
a' = R*J*u(t) - e*N*N*J*u(N*t)
n' = a'/s - a*dot(a,a')/s^3
p' = q' - r*n'
```

The generating curve curvature in this CCW convention is

```
kappa_q = [R^2 + e^2*N^3 - R*e*N*(N+1)*cos(Z*t)] / s^3
regularity = 1 - (r+c)*kappa_q
kappa_profile = kappa_q / regularity
```

Require positive regularity on the retained branch; a zero indicates a cusp, and a negative region indicates local offset foldover. Convex profile curvature is positive here; concave is negative. Qi's Eq.(9) uses the opposite sign convention for its curvature radius: negative convex, positive concave. Do not mix its signed radius with a curvature convention from another implementation.

For input angle theta, disc A center is `C_A=e*u(theta)` and its body angle is `beta_A=-theta/Z`. Ring roller j has world center `P_j=R*u(2*pi*j/N)`. Its nominal conjugate parameter is `t_j=2*pi*j/N+theta/Z`; the identity

`C_A + Rot(beta_A)*q(t_j) = P_j`

is an exact, useful regression invariant. The contact point is `C_A+Rot(beta_A)*p(t_j)` and its normal rotates by `Rot(beta_A)` without translation. Ideal roller-to-contact distance is r. Test all ring rollers over a full input revolution and several N values; do not validate only one animation frame.

For disc B, use eccentric theta+pi and matching profile body angle `beta_B=-(theta+pi)/Z`. The output-hole pattern must be indexed relative to that body frame so both discs drive the same output-carrier orientation. Simply translating a copied disc to the other eccentric, or adding pi to a body angle without checking lobe parity and hole indexing, is not a generally valid construction.

## Pressure angle: state the definition on the graph

Li Eq.(5), PDF p.5, defines the **profile pressure angle** as the acute angle between the contact common normal and the velocity direction due to rotation about the disc's own center:

```
t_rot = J*p/|p|
alpha(t) = acos(clamp(abs(dot(t_rot,n)),0,1))
         = acos(clamp(abs(cross(p,n))/|p|,0,1))
```

It ranges from 0 to 90 degrees. The absolute value removes the sign of the transmitted torque; the signed lever arm must still be retained separately for deciding which flank carries load. At theoretical tip and root, alpha is 90 degrees, and torque leverage is zero. Thus a whole-profile maximum of 90 degrees is expected and is not itself a design failure.

Distinguish these summaries:

- Whole nominal profile minimum and maximum.
- Pressure-angle range among modeled loaded contacts at the current input phase.
- Load-weighted mean, maximum-force contact pressure angle, and fraction of sampled profile below a chosen threshold.
- Plot alpha versus the declared profile parameter, normalized lobe phase, or input angle. They are different abscissae.

This definition uses the **rotational tangent about the disc center**, not the full instantaneous material velocity in the stationary housing frame. Substituting the latter silently changes the pressure-angle convention. A modified profile must use its own derivative-derived normal if one reports its actual pressure angle. The nominal pressure angle may instead be deliberately used as the independent variable in a relief law, but label that choice.

### Unresolved Li numerical benchmark discrepancy

Li Table 1, PDF p.5, uses N=40, Z=39, R=82 mm, r=3.5 mm, e=1.5 mm. It reports a minimum pressure angle of 42.24 degrees, PDF pp.6/11, at a stated pin rotation of 137.49 degrees. An independent evaluation of its Eq.(2) geometry with the normal derived from the curve and its Eq.(5) definition gives **41.842473 degrees**, with normalized half-lobe phase Z*t approximately 42.2388 degrees. Using the printed mixed-sign normal in Eq.(3) gives about 46.260489 degrees. Neither reproduces 42.24 degrees. This is a source/convention discrepancy, not a reason to alter a correct normal to force agreement. Retain it as an unresolved benchmark; do not claim validation against the published minimum until its convention or source calculation is clarified.

The independent check used 100001 evenly spaced parameters across one half-lobe. Derivative-normal orthogonality, unit normal length, conjugate contact closure, rotational symmetry, and finite-difference agreement are stronger internal invariants than matching this unresolved number.

## Profile modifications and backlash

Li Eq.(4), PDF p.4, offsets the theoretical profile along its normal. A uniform normal relief is a legitimate limited model, but it is not the paper's complete pressure-angle-dependent optimized relief.

Li pp.6-8 proposes a reference point at minimum nominal pressure angle, small relief there, and greater relief toward tip and root. A dimensionally and endpoint-consistent cosine interpolation is

`deltaL = deltaL0 + (deltaLend-deltaL0)/2 * [1-cos(pi*(alpha-alpha0)/(alphaEnd-alpha0))]`.

Use the correct tip/root branch and bounded normalized parameter. This expression is an explicit correction of the printed Eq.(9), discussed below, not an unqualified literal transcription. Varying relief changes the curve normal and conjugacy; simply using the nominal contact parameters afterward is an approximation.

A no-load transmission-error or backlash solution requires actual contact search, not an arbitrary angular penalty. Li Eq.(10), PDF pp.8-9, enforces coincident contact positions and parallel normals; Eq.(11), p.9, defines output-angle deviation from the ideal ratio. Its reversal procedure, pp.10-11, finds the **first contact** after the load direction reverses. The minimum of individual contact-closing angles governs initial engagement. Clearance, elastic lost motion, and full reversal backlash are different metrics.

For an explicitly labeled small-displacement estimate only, one contact's angular clearance is approximately `gap/abs(lever_arm)`. At a zero lever arm this is undefined/infinite, not zero. A scalar estimate cannot be presented as the full drive's measured backlash or manufacturing tolerance budget.

## Contact and load models

Qi Sections 3.1-3.5, PDF pp.5-9, solves clearance, deformation and friction together. It includes three interacting contact families: ring roller/disc, output pin/hole, and eccentric bearing/disc, plus input-shaft friction. It searches unloaded contact, determines an active set, solves nonlinear contact deflection, then enforces disc force and moment equilibrium. The eccentric support is compliant. The manuscript describes a Levenberg-Marquardt solve, PDF pp.14-15. Reproducing only its profile equation is not reproducing its CDFM method.

Dion PDF p.8 explicitly assumes one disc takes half the complete reducer torque for a balanced two-disc device. This is an assumption, not a consequence guaranteed by 180-degree phasing. Different clearances, stiffnesses, misalignment, and machining errors can break equal load sharing.

Dion Eq.(15), PDF p.8, gives a nominal housing-contact force shape proportional to

`(R/Q)*sin(phi)/sqrt(1+(R/Q)^2-2*(R/Q)*cos(phi))`, with `Q=N*e`,

on the load-carrying half-cycle and zero on the opposite half. Its Eq.(16) assumes a half-sinusoidal output-pin force distribution. Their amplitudes are found from equilibrium, not chosen independently. These are nominal load-distribution assumptions.

A transparent reduced scalar compliance model may instead use

```
delta_i = max(0, lever_i*rotation - gap_i)
F_i = contactLaw(delta_i)
sum(lever_i*F_i) = applied_disc_torque
```

with only positive torque-carrying lever arms. A constant-stiffness special case has `F_i=K_i*delta_i`. With zero gaps and equal K, `F_i=T_disc*lever_i/sum(lever_j^2)`. This model predicts engaged contact count and local load concentration under its fixed-center, small-deflection assumptions. It does **not** solve coupled eccentric displacement, friction feedback, nonlinear housing flexure, output-carrier deformation, or the full CDFM equilibrium. Expose this model level in the interface and exports.

### Hertz line-contact estimates

For elastic materials 1 and 2,

```
1/E_star = (1-nu1^2)/E1 + (1-nu2^2)/E2
1/R_star = 1/r_roller + kappa_disc      # CCW profile, convex-positive convention
half_width = sqrt(4*F*R_star/(pi*L*E_star))
peak_pressure = 2*F/(pi*half_width*L)
```

These correspond to Qi Eqs.(22)-(24), PDF p.5, after using a consistent sign and material convention. A concave disc flank has negative curvature. Require positive finite equivalent curvature; do not use an absolute value to turn an impossible or conformal contact into a plausible stress. For an output pin in a circular hole, `1/R_star=1/r_pin-1/r_hole`.

The model assumes elastic, smooth, locally nonconformal line contact, small contact patch, and adequate contact width. It excludes finite-width edge loading, crown/end relief, plasticity, surface roughness, detailed lubrication films, anisotropy and layer interfaces of printed parts. Pressure is not von Mises stress. A contact-pressure allowable or safety factor needs user-supplied material/process/heat-treatment evidence; Young's modulus alone is not an allowable stress. A full gearbox torque rating also requires shaft, bearing, pin bending/shear, disc ligament, housing, fastener and fatigue checks.

Qi Eq.(22) includes a nonlinear contact approach expression, with logarithmic terms involving radii and contact half-width. Its numerical inverse can provide F(delta), but validity and monotonicity must be checked in the operating range. A constant K or a generic exponent is a different model.

## Efficiency and loss accounting

Both Dion Eq.(2), PDF p.5, and Qi Eq.(49), PDF p.9, use a power-ratio definition. For a positive-power motoring estimate with imposed output load:

```
P_out = abs(T_out * omega_out)
P_loss = sum_contact(mu_i*F_i*abs(v_slip_i))
       + sum_bearing(M_drag_i*abs(omega_rel_i))
       + seal_loss + other_explicit_losses
P_in = P_out + P_loss
eta = P_out/P_in
T_in = P_in/abs(omega_in)
```

Use SI units for these power calculations. At zero speed, ratio of powers is undefined; show N/A. At zero load and positive drag, efficiency is zero while power is being consumed. Do not silently clamp an inconsistent model into a 0-100 percent display. A loss estimate based on ideal geometry and uncoupled normal loads is a first-order quasi-static estimate, not experimentally validated performance.

Relative material velocity for a body with center velocity Vc and angular velocity omega is `v=Vc+omega*J*(contact-C)`. Compute slip from the two contacting surface velocities projected onto the common tangent. A fixed solid pin has zero surface velocity; a freely rotating roller generally does not. Applying fixed-pin sliding losses to a rolling-pin design without saying so can be a large error. A rolling/bearing effective friction coefficient is an explicit empirical loss parameter, not a dry sliding coefficient interchangeable with it.

Qi's study, PDF pp.14-15, identifies eccentric and input-shaft friction as influential in its examples. Its authors explicitly state that friction/damping constants need identification for actual lubrication and bearing conditions and that their model better supports relative optimization than absolute prediction without calibration. Do not inherit a default 90-95 percent efficiency from geometry or presume efficiency depends only on pressure angle.

Dion's two-disc experimental reducer had 19 lobes, 20 ring pins, nominal 7.5 kW and 1500 rpm (PDF p.3). Measurements used controlled oil temperature around 33 C (PDF p.6). Its Appendix B, PDF p.14, records at approximately 1001 rpm: 30.7 Nm output / 3.01 Nm input giving about 0.54 efficiency, and 450.5 Nm / 26.67 Nm giving about 0.89 efficiency. These are results for that device, not transferable design constants.

Dion's rigid model produces poor load-dependent efficiency trends (PDF pp.9/11). The improved model introduces a condensed nonlinear stiffness `F=k*y*abs(y)^(p-1)` and solves a differential equation (Eqs.34,43-49, PDF pp.10-11). The exponent **p=2.35 is identified from experimental results**, and the illustrated coefficient is `1.5e10 N/m^2.35` (PDF pp.11-13). Neither is universal. The model's effective stiffness cannot be calculated from Young's modulus alone, and choosing p=2.35 does not establish validation of another reducer.

## Values defensibly calculable and useful plots

The following inventory separates direct geometry/kinematics from model-dependent estimates. A comprehensive GUI should make the distinction visible.

| Quantity | Required inputs / basis | Status |
|---|---|---|
| Signed ratio, output speed, input/output angular position | N, speed, input angle | Exact ideal kinematics |
| Disc centers, phase separation, angular velocity | e, N, input angle/speed | Exact ideal two-phase kinematics |
| Nominal profile coordinates, normals, curvature, tip/root envelopes | N,R,r,e | Analytic geometry on a regular branch |
| Profile pressure-angle range and distribution | Profile + declared tangent convention | Geometric calculation |
| Pitch diameter, roller spacing, physical ring envelope, approximate overall axial stack | Explicit dimensions | Geometric calculation; housing dimensions need inputs |
| Output-hole radius | r_output+e+explicit radial clearance | Nominal circular pin/hole construction |
| Pin-to-pin, hole-to-hole, hole-to-bore and edge ligaments | Complete geometry | Geometric clearance checks, not strength certification |
| Profile area/perimeter and disc volume | Profile integration, bore/holes, thickness | Numerical geometry; show convergence |
| Disc mass and polar moment | Uniform density and complete disc profile | Geometry/material estimate |
| Eccentric center velocity/acceleration | e and speed | Exact ideal kinematics |
| Per-disc centrifugal force | Disc mass*e*omega_in^2 | Rigid balanced-disc estimate |
| Ideal net first-order shaking force | Two equal masses, equal e, 180-degree phase | Cancels; does not imply zero bearing load or rocking couple |
| Residual shaking force / rocking couple | Mass/e mismatch, axial disc-center separation | Additional assumptions required |
| Ring and output-pin load distributions / engaged count | Load-sharing model and geometry/clearance | Model-dependent estimate |
| Local Hertz half-width / peak pressure | Local load, signed curvature, L,E,nu | Elastic line-contact estimate |
| Eccentric bearing reaction | Complete planar force balance | Model-dependent; distinguish static and inertial parts |
| Angular deflection / secant or tangent stiffness | Clearance and calibrated contact/support compliance | Model-dependent; distinguish definitions |
| Backlash / transmission error | Actual contact search in both directions | Requires dedicated contact solve; no arbitrary scalar substitute |
| Frictional losses, efficiency, input torque | Normal forces, surface slip, bearing/seal loss inputs | Model-dependent estimate requiring calibration |
| Bearing life, fatigue life, continuous torque rating, thermal equilibrium | Catalog ratings, duty cycle, material fatigue/contact allowables, thermal boundary data | Cannot infer from nominal geometry alone |

Useful graphs are: one-lobe pressure-angle and signed-curvature traces; force and Hertz pressure versus ring-pin index for each disc; contact force/pressure maxima, active contact count, bearing reaction and estimated loss versus input angle; load sweep of efficiency/loss/deflection; stiffness versus load; and parameter sensitivity for e/R, roller size, relief and friction. Avoid drawing nominal full-contact graph values as though they prove actual contact under positive clearance. Keep phase-resolved results separate from cycle means and maxima. For exported CSV, include units, parameters, model label and sampling resolution.

## Source equation issues that must not be copied uncritically

These observations are based on the rendered original pages, not only text extraction. They should remain visible in research documentation rather than silently rewritten in an attribution claim.

1. **Li Eq.(3), PDF p.4:** the printed normal has an x sign inconsistent with the derivative of Eq.(2), while the y sign is outward. The stated homogeneous direction vector ends in 1. Compute an actual unit normal from the profile or envelope; direction vectors have homogeneous coordinate 0, and must not inherit translation. Eq.(4)'s coordinate expression agrees with normal offset using a consistent outward normal.
2. **Li Eq.(9), PDF p.8:** the printed placement of `deltaL0` inside the factor `(deltaLtip-deltaL0)/2` fails units and the stated reference endpoint. The cosine interpolation shown above corrects this explicitly and reproduces the required endpoints; it is not a literal reproduction.
3. **Qi Eqs.(17),(19), PDF p.4:** the printed transformation of a normal direction adds the position translation. Unit direction vectors must rotate only. Adding a displacement to a normal is dimensionally inconsistent.
4. **Qi Eq.(22), PDF p.5:** the contact half-width expression as printed combines material indices differently from the standard reduced-modulus expression. The equivalent modulus written above ensures symmetry and the correct compliance sum. Qi's example uses identical moduli and Poisson ratios, masking the distinction.
5. **Qi Eq.(46), PDF p.8:** the printed `T_e,f=T_e,f*r_e` is dimensionally inconsistent; the intended scalar bearing friction torque follows from force times radius. Compute vector moments with a clear cross-product order throughout; signs in extracted equations should not determine the implementation convention.
6. **Dion PDF pp.6/7/11:** signed ratio notation sometimes switches to magnitude after deriving the negative fixed-ring ratio. Keep direction in kinematics and positive power magnitudes in efficiency explicitly separate.
7. **Dion Eq.(46), PDF p.11:** Palmgren's empirical coefficient is unit-dependent. The equation by itself does not justify silently combining a numerical coefficient with arbitrary mm or m inputs. A fully documented unit convention is necessary before implementation.
8. **Li reported minimum pressure angle:** the discrepancy detailed above remains unresolved. Do not claim agreement or use a forced regression target of 42.24 degrees.

## Validation requirements

- Check profile periodicity, Z-fold rotational symmetry, position/derivative continuity, unit normals, and normal/tangent orthogonality.
- Check exact ring-center conjugacy and roller surface tangency for every pin throughout a full input revolution for both discs.
- Check two-disc output-hole indexing, especially even/odd lobe counts and varying output-pin count.
- Check fixed-ring direction and -1/Z speed relation analytically and by animation differentiation.
- Check dimensional scaling: at fixed dimensionless geometry pressure angles do not change; areas scale with length squared; volumes and masses with length cubed for proportionately scaled thickness; curvatures scale inversely with length.
- Check zero friction/drag gives eta=1 in a steady ideal model, positive losses never improve efficiency, and power balance closes numerically.
- Check torque balance and nonnegative unilateral contact forces; display residual and convergence status for any nonlinear solve.
- Check constant-load results converge as phase samples and profile resolution increase; curves and CAD export sampling need different accuracy controls.
- Check Hertz results against known cylinder/plane and cylinder/cylinder limits and use unequal-material tests to catch the paper index issue.
- Do not claim a paper model has been reproduced until the complete boundary conditions and parameter sets are matched, residuals are reported, and reference results are independently compared.

This evidence supports a useful research simulator with exact nominal geometry and explicitly graded analysis models. It does not support presenting every predicted stress, efficiency or torque capacity as experimentally validated merely because equations and citations are present.
