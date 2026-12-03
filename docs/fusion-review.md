# Fusion script audit and two-disc indexing

## Complete 2D exports for Fusion

The Export page now produces a complete assembly drawing as well as a separated-parts drawing. Both contain two closed cycloid contours, each disc's central bore and output holes, every ring roller outside circle, and every output pin outside circle. Exact circles remain DXF `CIRCLE` entities. Disc profiles are bounded-error closed `LWPOLYLINE` entities; the default export tolerance is 0.01 mm. This tolerance bounds the polygon approximation, not a manufacturing fit or running clearance.

The four component layers are `DISC_A`, `DISC_B`, `RING_ROLLERS` and `OUTPUT_PINS`. Each disc's outline and holes share one layer so Fusion can create one complete sketch per disc. Both discs are always exported. No bearing inner diameters, races, fasteners or housing dimensions are inferred from outside diameter alone.

The assembled drawing uses input angle zero, independent of the animation. It applies the centre translations, disc rotations and B-hole indexing derived below. All sketch entities are planar at z=0; axial disc separation is an extrusion step. The separated-parts drawing preserves each component group's dimensions but moves the groups apart; those layout offsets are not mechanical assembly positions.

### Import workflow

Autodesk documents the units and per-layer controls in [Insert a DXF file](https://help.autodesk.com/cloudhelp/ENU/Fusion-Model/files/SLD-INS-DXF.htm).

1. Open a mechanical design in Fusion's **Design** workspace.
2. Choose **Insert > Insert DXF**, select the **XY plane**, and select the downloaded file from your computer.
3. Set units to **Millimeter**, choose **One Sketch per Layer**, enable all four layers, and leave X/Y insertion offsets at zero for an assembly file.
4. Hide the other sketches while selecting one disc's material region. Its central bore and output holes must remain empty.
5. Extrude disc A from z=0 to z=thickness. Extrude B from z=thickness+gap to z=2*thickness+gap. Use separate bodies/components.
6. Use the ring/output sketches to place the actual bearings or create the desired pin bodies. The circles specify contact outside diameters and centre locations only.

For the supplied 36-pin reference, there are 2 profile polylines and 56 circles: 36 ring rollers, 6 output pins, and 7 holes per disc. Ring pitch diameter is 68 mm, both roller families are 5 mm OD, the bore is 21 mm, eccentricity is 0.75 mm, output pitch diameter is 44 mm, and output-hole diameter is 6.5 mm with zero extra clearance. Each disc is 5 mm thick and the gap is 1 mm, so the B extrusion spans z=6 to 11 mm.

### File-format correction and verification boundary

On 2026-11-12 the minimal hand-written R2000 file passed an `ezdxf` audit but failed in native Fusion with **DXF file failed to insert**. Fusion's local log reported failure in `DxfTranslator` before sketch conversion. Reading with `ezdxf` silently supplied missing default tables and layout objects before `audit()`, so zero reported repairs did not establish strict interoperability.

Resaving the same geometry through `ezdxf` produced `examples/reference-36-pin-assembly-normalized.dxf`. Native Fusion loaded this file in Insert DXF preview, recognized millimetres, displayed the geometry, and listed all four component layers. This confirmed a document-structure problem independent of the cycloid equations. The exporter now uses a deterministic complete R2000 template with standard tables, model/paper space blocks, layout dictionaries and unique entity handles; it needs no Python dependency at runtime.

The independent audit checks raw serialized structure before `ezdxf` can supply missing objects, then checks entity counts, closures, units, owner references, geometric transformations, exact hole/pin dimensions and nominal roller contacts. All seven cases pass, including nonzero input angles, odd output counts and clearances. Final reference entity geometry is identical to the normalized Fusion-preview file (maximum coordinate/radius difference 0 mm). The largest tested polygon ring-contact deviation is 0.002736 mm at 0.01 mm profile tolerance. All 44 automated tests, static render checks and the production build pass. Automated numerical checks do not certify manufacturing accuracy or measured performance.

**Live verification limit:** the normalized reference reached a successful Fusion import preview. Computer Use then stopped when the browser URL could not be verified. A completed sketch insertion/extrusion, a live import of the final template-based writer, and the browser download interaction have not been confirmed. Keep this distinction when reporting compatibility.

This note records an independent review of the supplied `CycloidalDrive.py`, README and manifest. The script is a sketch generator, not a dynamic or efficiency simulator. Its adjacent `LICENSE.md` contains the MIT license, copyright 2018; the manifest names woodenCariper as author.

## Geometry convention

Use millimetres and radians. Let N be the number of fixed ring rollers, Z = N - 1 the disc lobe count, R the roller-centre pitch radius, e the eccentricity, and r the roller radius. The source uses the epitrochoid

    c(t) = (R cos(t) - e cos(Nt), R sin(t) - e sin(Nt)).
    n(t) = (R cos(t) - Ne cos(Nt), R sin(t) - Ne sin(Nt)) / |c'(t)|.
    q(t) = c(t) - r n(t).

Here n is the outward unit normal. An additional positive normal clearance c_n replaces r with r + c_n. This is an explicit normal-offset modification, not an arbitrary radial reduction. The sufficient regularity conditions include Ne < R and 1 - (r + c_n) kappa_c(t) > 0 throughout the profile, where kappa_c is the signed curvature of c.

    kappa_c(t) = [R² + N³e² - RNe(N+1) cos(Zt)]
                 / [R² + N²e² - 2RNe cos(Zt)]^(3/2).

Adjacent physical rollers also require r < R sin(pi/N). Disc-hole overlap and minimum ligaments are separate checks that the source does not fully perform.

## Two phases are not an arbitrary drawing rotation

For input angle theta and phase phi in {0, pi}, the disc centre is

    C = e (cos(theta + phi), sin(theta + phi)),
    psi = -(theta + phi)/Z.

The world profile is C + Rot(psi) q(t). At ring pin angle beta_j = 2pi j/N, choose t_j = beta_j - psi. Then

    C + Rot(psi) c(t_j) = R (cos(beta_j), sin(beta_j)).

Thus the nominal surface is exactly one roller radius from that ring centre along the common normal. The signed speed ratio is omega_out/omega_in = -1/Z.

Disc B must have profile orientation psi_B = psi_A - pi/Z, modulo one tooth pitch 2pi/Z. Its local output-hole pattern is indexed +pi/Z relative to disc A so the world hole patterns rotate with the same output carrier. For M output holes at pitch radius L, A local hole angles are 2pi k/M; B local hole angles are 2pi k/M + pi/Z. In both discs, the hole-to-corresponding-output-pin centre distance is exactly e. Therefore the nominal hole radius is output-pin radius + e; additional output radial clearance increases that radius.

Two physically identical discs are only possible with a compatible indexing of the complete profile-plus-hole pattern. A 180-degree physical part rotation works for odd Z and even M. More generally an equivalent orientation exists if M/gcd(M,Z) is even. The simulator/export convention uses explicitly indexed A/B holes and therefore supports all otherwise valid counts without implying that both parts are identical.

## Pressure angle convention

The source calculates the angle between the profile tangent and the radius from the disc centre. After folding to an acute angle, this is equivalent to the angle between the surface normal and the local circumferential direction about the disc centre:

    alpha = acos(abs(n dot Jq) / |q|),  0 <= alpha <= pi/2,
    J(x,y) = (-y,x).

This definition must be stated: a contact at alpha = 90 degrees has zero moment arm about the disc centre. An unqualified 'pressure angle' can conceal a different reference direction. The supplied implementation subtracts two atan2 values and applies only a partial fold, so a vector dot-product definition is more robust over a full revolution.

## Source implementation limitations

- `getTrochoidParallelCurvePoints` samples at approximately equal arc length, then `sketchFittedSplines.add` interpolates the points. There is no measured or guaranteed deviation tolerance for that CAD spline. The default is only six points per tooth.
- Source inputs labelled 'Centor to hole distance' and 'Centor to pin distance' are actually pitch-circle diameters: the code divides their values by two.
- Source lengths use Fusion internal units, normally centimetres. A browser simulator should keep an explicit millimetre convention and exports must declare units.
- The source is single-phase and lacks load sharing, stress, friction, thermal, bearing-life, dynamics, and efficiency models. Those cannot be inferred from its successful sketch construction.
- Bisection assumes an appropriate bracket; generic calls do not check sign changes or report nonconvergence.

## Independent numerical check

The geometry-only class was extracted with Python AST and executed without importing or starting Fusion. For N=11, R=40 mm, e=2 mm, r=5 mm:

| t, rad | q_x, mm | q_y, mm |
|---|---:|---:|
| 0 | 33.00000000000000 | 0.00000000000000 |
| pi/50 | 33.90999622569083 | 3.477014965014167 |
| pi/20 | 35.11631786059916 | 5.976577737071823 |
| pi/10 | 35.18909110292067 | 11.43362879187305 |

The source's minimum pressure angle is 54.80772361662879 degrees; maximum admissible normal offset from its curvature calculation is 13.205112646244256 mm. The ring-contact identity above was checked for N = 7, 10, 11, 21, both phases, multiple input angles, and every ring pin. The largest radius residual was 1.96e-14 mm for the tested configurations. This is a kinematic consistency test, not physical gearbox validation.
