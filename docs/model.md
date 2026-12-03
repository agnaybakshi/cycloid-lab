# Implemented mathematical model

Implementation: [`src/model.ts`](../src/model.ts). Numerical record: [validation.md](validation.md). Source equations and paper-specific caveats: [research-notes.md](research-notes.md). Fusion geometry comparison and indexing: [fusion-review.md](fusion-review.md).

## Scope and units

This model always has two cycloidal discs in one fixed-ring reduction stage. There are N ring rollers and Z=N−1 lobes. Eccentric phases differ by π. The signed input/output speed ratio is −Z. Output torque is entered as a nonnegative motoring-load magnitude; input speed may be positive, negative or zero. Regenerative/backdriving efficiency and static self-locking are not solved.

| Input or result | Units/convention |
|---|---|
| Geometry, curvature radius, Hertz half-width | mm |
| Signed curvature | mm⁻¹; convex positive, concave negative |
| Elastic modulus, Hertz peak pressure | MPa = N/mm² |
| Force | N |
| Applied torque and reported torque | Nm; multiply by 1,000 inside mm-based moment equations |
| Speed input | rpm; converted to rad/s for velocities/power |
| Material density | kg/m³ |
| Mass and polar inertia | kg and kg m² |
| Sliding velocity and power | m/s and W |
| Geometric angle parameter | radians |
| Pressure-angle results | degrees |
| Efficiency | dimensionless fraction or `null` when undefined |

`bearingRadius` is an effective friction radius, not an automatically selected bearing catalog size. `discGap` is the axial gap between the faces of the two discs. `stackThickness=2*discThickness+discGap` excludes covers, output plates, shaft features and bearing shoulders.

## Analytical profile

Let `u(t)=[cos(t),sin(t)]` and `J[x,y]=[-y,x]`. In the disc's own frame:

```text
b(t) = R*u(t) - e*u(N*t)
a(t) = R*u(t) - N*e*u(N*t)
s(t) = |a(t)|
n(t) = a(t)/s(t)
q(t) = b(t) - (r + c)*n(t)
```

`R` is ring pitch radius, `r` the physical ring-roller radius, `e` eccentricity and `c` uniform normal profile clearance. Increasing `c` removes material from the disc while leaving physical rollers unchanged. The code computes first and second derivatives analytically by differentiating `a/s`. It does not obtain normals or curvature from the display polyline.

The regular curtate branch requires `k=N*e/R<1`. A small numerical margin is imposed. Its signed base curvature is:

```text
kappa_b = (R² + N³e² - RNe(N+1)cos(Zt)) / |a(t)|³
q' speed factor = 1 - (r+c)*kappa_b
kappa_q = kappa_b / (1 - (r+c)*kappa_b)
```

The maximum positive base curvature is obtained from the exact stationary points in `x=cos(Zt)`, including x=±1 and the single interior candidate when it lies inside the interval. Thus cusp validation is not based only on a sampled curvature graph. Nonpositive offset factor is rejected.

The pressure angle is:

```text
alpha = acos(abs(dot(J*q/|q|, n)))
```

It uses the rotational tangent about the disc center, not the full stationary-frame surface velocity. Tips and roots have 90° pressure angle and zero ideal torque leverage. The whole-profile range differs from the range among modeled loaded contacts. Uniform normal offset retains the normal direction but changes the location vector in this definition.

## Two-disc kinematics and holes

For disc index d=0,1 and input angle θ:

```text
phase_d = d*pi
C_d = e*u(theta + phase_d)
psi_d = -(theta + phase_d)/Z
output_angle = -theta/Z
local_output_hole_phase_d = phase_d/Z
```

Disc B's body orientation differs by −π/Z, and its local hole pattern is indexed by +π/Z. This makes both hole-center patterns follow the same output carrier. A generic copied disc rotated by 180° does not satisfy this construction for every lobe count and hole pattern.

The physical output pin radius is `r_o`, its distribution radius is `R_o`, and its matching circular hole radius is `r_o+e+c_o`. The graphics and exports include output clearance `c_o`. The force model uses `c=c_o=0`, because it does not solve clearance take-up.

For ring pin j at `beta_j=2*pi*j/N`, the exact nominal contact parameter on disc d is `t_j=beta_j-psi_d`. Then:

```text
C_d + Rot(psi_d)*b(t_j) = R*u(beta_j)
```

The transformed nominal profile point lies exactly one physical roller radius from that roller center. This invariant is tested for every roller and both phases over many angles.

## Area, perimeter, mass and inertia

Composite Simpson quadrature uses 1,024 panels across one repeated lobe. With q and its exact derivative:

```text
A_outer = Z * integral_one_lobe cross(q,q')/2 dt
perimeter_outer = Z * integral_one_lobe |q'| dt
J_area_outer = Z * integral_one_lobe |q|²*cross(q,q')/4 dt
```

The central circular bore and all circular output holes are subtracted analytically. Each off-center hole removes area polar moment `pi*r_h²*(r_h²/2+R_o²)`. Multiplying net area by thickness gives volume. Mass uses the conversion from mm³ to m³. Polar mass inertia uses `density*thickness*J_area*10^-15` to obtain kg m².

The reported perimeter is the **outer profile perimeter only**; it excludes bore/hole circumferences. `area` and `volume` are net material quantities for one disc. `massPerDisc` is for one disc, not the housing or complete assembly. `polarInertia` is about the disc's own center. The outer-hole ligament is a numerical segment-distance check of both indexed hole patterns; it is not a certified CAD tolerance or structural criterion. Hole/bore and adjacent-hole spacing checks are exact circular-geometry calculations.

## Reduced contact-force model

The user specifies the output load and the fraction carried by disc A; disc B takes the remainder. Half load per disc is the default assumption. For positive input rotation the output rotates clockwise. The ring's force on a disc acts along `−n`. Its signed clockwise torque arm is `l=cross(q,n)`, transformed consistently to world coordinates. Negative input rotation reverses the active flank.

For each disc, only positive torque-carrying arms are active. The nominal load law is:

```text
F_i = 1000*T_disc*max(l_i,0) / sum(max(l_j,0)²)
```

This follows from equal normal stiffness and an infinitesimal common torsional displacement at zero gap. The same torque-normalization construction is applied to the output pins with their appropriate normal and lever. All contact forces are nonnegative. The eccentric-bearing reaction balances the sum of normal ring/output forces. The bearing reaction is not an independently predicted bearing-contact distribution.

This is a torque-only load-sharing model. It omits actual contact gaps, support translations, nonlinear compliance, friction-force feedback and inertial loads. Force and moment residuals near zero show that this model is implemented consistently; they do not validate its assumptions for a real gearbox. No stiffness value is returned because the equal-stiffness normalization cancels the unknown stiffness rather than identifying it.

## Hertz line contact

```text
1/E* = (1-nu_disc²)/E_disc + (1-nu_pin²)/E_pin
1/R*_ring = 1/r + kappa_q
1/R*_output = 1/r_o - 1/(r_o+e)
b = sqrt(4*F*R*/(pi*L*E*))
p0 = sqrt(F*E*/(pi*L*R*))
```

`b` is contact **half-width**, `L` is the thickness of one disc and `p0` is peak contact pressure. A nonpositive/nonfinite equivalent radius returns `null`, rather than using an absolute value. Contact stress always uses nominal geometry when clearance is nonzero. The peak result on a snapshot/analysis includes both ring contacts and output contacts; individual families remain available in their separate arrays.

The estimate assumes elastic local line contact with a small contact patch. It excludes edge loading, finite-width corrections, roughness, lubrication film, plasticity and material fatigue. An advisory is added when a calculated half-width exceeds 10% of the contact length or equivalent radius. That threshold is a screening flag, not a validity theorem.

## Slip, losses and efficiency

Ring pins are stationary and do not spin independently. Output pins are fixed to the output carrier and have no independent roller spin. For a point P on a disc:

```text
v_disc(P) = omega_in*J*C + omega_out*J*(P-C)
v_slide_ring = abs(dot(v_disc, J*n))
v_slide_output = abs(omega_in-omega_out)*e
```

Distances in those velocity formulas are converted from mm to metres before power is computed. The two contact families use `P_friction=sum(mu*F*abs(v_slide))`. Freely rolling rollers generally have different surface velocities and bearing losses; entering a small effective coefficient is an empirical approximation, not a solved rolling model.

```text
P_bearing = sum_discs(mu_b*|bearing_reaction|*r_b*|omega_in-omega_out|)
P_seal = T_seal*|omega_in|
P_churning = C_churning*|omega_in|³
P_out = T_out*|omega_out|
P_in = P_out + P_ring + P_output + P_bearing + P_seal + P_churning
eta = P_out/P_in
T_in = P_in/|omega_in|
```

The churning coefficient has units **W/(rad/s)³**. It is an explicit empirical loss input, not a lubricant-independent formula. Seal torque is in Nm. At zero speed, efficiency and operating input torque are `null`. At zero output load with positive drag, efficiency is zero. Phase variation in calculated input torque represents the reduced model's changing losses; it is not predicted transmission error or a dynamic torque-ripple model.

Efficiency-versus-load/speed sweeps exploit the reduced model's linear force scaling: normal-force losses are proportional to imposed torque times speed. Seal loss scales with speed, and churning with speed cubed. Changing this constitutive model requires changing that sweep assumption as well.

## Averaging, extrema and imbalance

The GUI phase series covers one input revolution. Output-hole indexing can require additional revolutions before the complete geometry repeats. A sufficient repeat is:

```text
repeat_input_revolutions = Z/gcd(Z, outputCount)
averaging_samples = max(requested_samples,
    min(8192, max(360, repeat_input_revolutions*requested_samples)))
```

Mean losses and global sampled peaks are accumulated over that full period. States are streamed to keep memory bounded. Phase-grid aliasing remains possible, especially at high tooth counts; refine and shift the grid when a research conclusion depends on a small difference.

Equal masses on opposite eccentric phases cancel their net first-order translational centrifugal force. Each disc still has centrifugal-force magnitude `m*e*omega_in²`. Axial separation between their centers leaves a rocking couple of magnitude `F*(discThickness+discGap)`, with lengths converted to metres. These inertial quantities are reported separately and are not included in the quasi-static bearing reaction or its loss term. The program warns when per-disc centrifugal force exceeds 10% of the nominal peak static bearing load.

`meshFrequency=N*abs(rpm)/60` is the relative lobe-passing frequency in the eccentric-carrier frame. It is not a universal prediction of the measured housing-vibration spectrum.

## Explicit exclusions

There is no clearance/deformation/friction equilibrium solver, optimized pressure-angle-dependent relief, nonlinear reversal contact search, total hardware backlash prediction, transmission-error analysis, nonlinear stiffness, transient multibody dynamics, bearing catalog selection, fatigue/thermal model or certified torque rating. The implemented first-order clearance backlash estimate is described in [backlash-research.md](backlash-research.md); it does not include all physical sources of lost motion. These fuller models require additional material, process, support, lubrication and experimental inputs. The user-supplied research papers describe richer approaches and are linked through the research memo without claiming those full models were reproduced.
