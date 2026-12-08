import { PARAMETER_META, type HelpContent } from './parameterMeta';

const pressure: HelpContent = {
  meaning: "Angle between the contact force normal and the turning direction around the disc centre.",
  increase: "Less torque leverage at the same contact radius.",
  decrease: "More torque leverage at the same contact radius.",
  caution: "Tip/root values of 90° have zero leverage; they do not prove self-locking. Judge loaded contacts.",
  formula: "Lever magnitude = contact radius × cos(angle)",
  diagram: "pressureAngle",
};
const efficiency: HelpContent = {
  meaning: "Useful output power divided by mechanical input power, using the chosen loss model.",
  increase: "Less calculated loss per unit of useful output power.",
  decrease: "More calculated loss per unit of useful output power.",
  caution: "An estimate for prescribed pin friction, not measured bearing-roller efficiency or backdrivability. Undefined at zero speed.",
  formula: "Efficiency = Pout / (Pout + losses)",
};
const force: HelpContent = {
  meaning: "Normal force at a contact, calculated from output torque and the assumed disc load split.",
  increase: "Greater demand on bearings, pins, disc and housing.",
  decrease: "Lower nominal part loads.",
  caution: "Uses nominal zero-clearance contacts and equal stiffness. Peak values are sampled; catalogue load capacity is not checked.",
  formula: "At fixed geometry: force ∝ output torque",
};
const hertz: HelpContent = {
  meaning: "Peak pressure in the small elastic contact patch between a roller and the disc.",
  increase: "More concentrated contact stress. Higher load, sharper curvature or shorter contact length raise it.",
  decrease: "Less concentrated contact stress in this elastic approximation.",
  caution: "Not a material safety factor. Plastic deformation, creep and bearing internal loads are excluded; cycle peaks are sampled.",
  formula: "At fixed geometry/material: pressure ∝ √(force / contact length)",
};
const eccentric: HelpContent = {
  meaning: "Reaction at one disc’s eccentric bearing that balances ring and output contact forces.",
  increase: "Higher bearing/shaft load and assumed bearing drag.",
  decrease: "Lower nominal bearing/shaft load.",
  caution: "Per-disc value. It excludes inertial loads and does not establish bearing life.",
};
const ligament: HelpContent = {
  meaning: "Width of remaining disc material between holes or between a hole and the outer edge.",
  increase: "More material remains in that section.",
  decrease: "A thinner section; zero means touching and negative means overlap.",
  caution: "Positive width only confirms separation. Strength still depends on load, material and print orientation.",
  diagram: "ligament",
};
const convexRadius: HelpContent = {
  meaning: "Radius of the sharpest outward bend on the finished cycloid edge.",
  increase: "Rounder flank and less sensitivity to profile error.",
  decrease: "Sharper flank; zero marks a cusp.",
  caution: "Compare with the manufacturing process. A positive value is not a load rating.",
  diagram: "curvature",
};
const minimumRadius: HelpContent = {
  meaning: "Smallest local bend radius, considering both inward and outward bends.",
  increase: "The tightest local bend is rounder.",
  decrease: "The tightest bend is sharper.",
  caution: "This value loses curvature sign. Use the signed-curvature graph to identify inward versus outward bends.",
  formula: "Local radius = 1 / |curvature|",
  diagram: "curvature",
};
const margin: HelpContent = {
  meaning: "How far the offset profile is from developing a mathematical cusp.",
  increase: "More geometric distance from cusp formation.",
  decrease: "Sharper convex flank; zero is a cusp and negative means a fold.",
  caution: "The 5% warning is a geometry screen, not a manufacturing tolerance or strength factor.",
  formula: "Margin = min[1 − (roller radius + relief) × base curvature]",
};
const ratio: HelpContent = {
  meaning: "Input revolutions required for one output revolution. The output rotates in the opposite direction.",
  increase: "Slower output and higher ideal torque multiplication.",
  decrease: "Faster output and lower ideal torque multiplication.",
  caution: "Motor resistance reflects through the ratio and motor inertia through its square. Neither gives a torque rating.",
  formula: "Ratio magnitude = ring pin count − 1",
};
const inputTorque: HelpContent = {
  meaning: "Running torque required from the motor at the chosen speed and output load.",
  increase: "More motor torque required.",
  decrease: "Less motor torque required.",
  caution: "Compare with the motor torque–speed curve, not holding torque. Startup, acceleration and backdrive torque are excluded.",
  formula: "Input torque magnitude = input power / |input angular speed|",
};
const loss: HelpContent = {
  meaning: "Mechanical power assigned to friction and drag, averaged over the assembly repeat.",
  increase: "More required input power and potential heating.",
  decrease: "Less calculated input-power overhead.",
  caution: "Friction coefficients are assumed. This is not a temperature or freely rolling bearing model.",
};
const phase: HelpContent = {
  meaning: "Angular position of the eccentric input shaft; 360° is one input revolution.",
  increase: "Advances the mechanism and changes which contacts carry load.",
  decrease: "Moves back through the phase sequence.",
  caution: "A 360° input plot may not repeat the complete output-pin arrangement. Summary values use the longer repeat.",
  formula: "One input turn gives 360° / (ring pin count − 1) output rotation",
};
const backlash: HelpContent = {
  meaning: 'Full angle the output can rock between opposing contacts while the input is held fixed. Calculated from profile relief and extra output-hole clearance.',
  increase: 'More free angular movement when direction reverses. Larger gaps generally increase it.',
  decrease: 'Less clearance-driven free movement. Tighter gaps also leave less allowance for manufacturing error.',
  caution: 'First-order small-clearance estimate. Bearing play, print error, wear and elastic twist are excluded. Zero means ideal entered geometry only.',
  formula: 'Backlash (°) = (upper output angle − lower output angle) × 180 / π',
  diagram: 'backlash',
};

/** Keys are visible UI labels. Aliases below cover the calculation register. */
export const RESULT_HELP: Record<string, HelpContent> = {
  'Clearance backlash': backlash,
  'Current output backlash': backlash,
  'Maximum output backlash': { ...backlash, meaning: 'Largest calculated output backlash among sampled phases across the complete assembly repeat. A sampled maximum may miss a sharper peak.' },
  'Minimum output backlash': { ...backlash, meaning: 'Smallest calculated output backlash among sampled phases across the complete assembly repeat.' },
  'Mean output backlash': { ...backlash, meaning: 'Average calculated output backlash over uniformly sampled input angles across the complete assembly repeat.' },
  'Sampled backlash range': { ...backlash, meaning: 'Smallest to largest calculated output backlash across the sampled assembly repeat. The graph below covers just one input turn.' },
  'Ring-only backlash maximum': { ...backlash, meaning: 'Largest calculated output backlash with your profile relief retained and extra output-hole clearance set to zero.', caution: 'An isolated scenario. Do not add it to the hole-only maximum: different discs or phases can control each result.' },
  'Hole-only backlash maximum': { ...backlash, meaning: 'Largest calculated output backlash with your extra output-hole clearance retained and profile relief set to zero.', caution: 'An isolated scenario. Do not add it to the ring-only maximum: different discs or phases can control each result.' },
  'Lower output play limit': { ...backlash, meaning: 'Negative output-angle limit relative to ideal alignment at the current input phase. Full backlash is upper minus lower, not either one-sided limit.' },
  'Upper output play limit': { ...backlash, meaning: 'Positive output-angle limit relative to ideal alignment at the current input phase. Full backlash is upper minus lower, not either one-sided limit.' },
  'Backlash through one input turn': { ...backlash, meaning: 'Calculated full output backlash at each fixed input angle from 0° to 360°. Both discs constrain the same output carrier; contact leverage changes with phase.' },
  'Reduction ratio': ratio,
  'Kinematic ratio, signed': ratio,
  "Output speed": {
    meaning: "Ideal rotation speed of the output shaft, opposite to input rotation.",
    increase: "Higher speed magnitude gives faster output and more power at the same torque.",
    decrease: "Slower output and less power at the same torque.",
    caution: "Assumes the motor can hold the requested speed. Stalls and acceleration are not simulated.",
    formula: "Output rpm = −input rpm / (ring pin count − 1)",
},
  'Profile pressure angle': pressure,
  'Pressure angle': pressure,
  'Minimum profile pressure angle': { ...pressure, meaning: 'Lowest pressure angle anywhere on one repeated profile lobe. It is a geometry summary; it is not the average angle of the force-carrying contacts.' },
  'Loaded pressure range': { ...pressure, meaning: 'Smallest and largest pressure angle among contacts with positive nominal ring force over the sampled repeat.', caution: 'The maximum can come from a contact carrying a tiny force. It is not a load-weighted quality score or a self-locking criterion.' },
  'Estimated efficiency': efficiency,
  'Mean efficiency': efficiency,
  'Peak contact force': force,
  'Peak ring contact force': { ...force, meaning: 'Largest nominal force on one ring roller/disc contact across the sampled assembly repeat.' },
  'Peak output contact force': { ...force, meaning: 'Largest nominal force at one output pin/hole contact, on one disc, across the sampled assembly repeat.' },
  'Peak Hertz pressure': hertz,
  'Peak Hertz contact pressure': hertz,
  'Peak eccentric reaction': eccentric,
  "Disc lobes / ring pins": {
    meaning: "Disc lobe count and fixed ring roller count. The ring has exactly one more roller.",
    increase: "More lobes give more reduction and closer spacing.",
    decrease: "Fewer lobes give less reduction and wider spacing.",
    caution: "Two discs are two phases of one stage, not two reduction stages.",
},
  "Shortening coefficient λ": {
    meaning: "Relative eccentricity: how large the offset is compared with ring pitch radius.",
    increase: "More pronounced lobes, usually lower pressure angle, but less cusp margin.",
    decrease: "Rounder profile but usually less torque leverage.",
    caution: "Below 1 is necessary, but finite rollers can cause a cusp earlier. Use the displayed cusp boundary.",
    formula: "λ = ring pin count × eccentricity / ring pitch radius",
},
  "Disc outside diameter": {
    meaning: "Twice the largest distance from a disc centre to its outer edge.",
    increase: "Larger radial package and usually greater disc mass.",
    decrease: "Smaller radial package.",
    caution: "The centre also moves by e. Allow for that swept motion when sizing the housing.",
},
  "Output hole diameter": {
    meaning: "Diameter of each output hole in the cycloid disc. It must allow the roller plus the disc’s eccentric motion.",
    increase: "Adds clearance and lost motion; removes material around the hole.",
    decrease: "Tighter engagement; below the minimum it binds during the orbit.",
    caution: "Minimum hole Ø = roller Ø + 2e. Any extra diameter is twice the additional radial clearance.",
    formula: "Hole Ø = roller Ø + 2e + 2 × extra radial clearance",
    diagram: "outputHole",
},
  "Two-disc stack": {
    meaning: "Axial length occupied by two discs and their gap.",
    increase: "Longer stack.",
    decrease: "Shorter stack.",
    caution: "End plates, bearings outside the discs and carriers add further length.",
    formula: "Stack = 2 × disc thickness + gap",
    diagram: "stack",
},
  "Mass per disc": {
    meaning: "Mass of one solid disc after removing its central bore and output holes.",
    increase: "Higher inertia, orbital force and rocking couple at the same speed.",
    decrease: "Lower mass-related loads.",
    caution: "Use the correct density. Infill and total gearbox mass are not calculated.",
    formula: "Mass = net disc volume × density",
},
  'Minimum ligament': ligament,
  'Minimum curvature radius': minimumRadius,
  'Minimum convex profile radius': convexRadius,
  'Profile regularity margin': margin,
  'Undercut margin': margin,
  "Eccentricity limit": {
    meaning: "Largest eccentricity before the current roller-offset profile forms a cusp.",
    increase: "More eccentricity is geometrically possible.",
    decrease: "Less eccentricity is geometrically possible.",
    caution: "Stay strictly below the boundary. Hole spacing and actual manufacturing fit impose additional constraints.",
},
  "Output mechanical power": {
    meaning: "Mechanical power demanded at the output shaft.",
    increase: "The motor must provide more power, plus losses.",
    decrease: "Less useful power is demanded.",
    caution: "This is a demand calculation, not proof the motor and gearbox can deliver it.",
    formula: "Power = output torque × |output angular speed|",
},
  "Mean input power": {
    meaning: "Mechanical power required at the input shaft, including estimated losses.",
    increase: "More mechanical power required from the motor.",
    decrease: "Less mechanical power required.",
    caution: "Electrical input is higher because motor and driver losses are not included.",
    formula: "Input power = output power + mean losses",
},
  'Mean input torque': inputTorque,
  'Mean required input torque': inputTorque,
  'Mean total loss': loss,
  'Mean loss': loss,
  "Relative lobe-passing frequency": {
    meaning: "Lobe-passage frequency measured relative to the eccentric carrier.",
    increase: "More mesh passages per second.",
    decrease: "Fewer mesh passages per second.",
    caution: "Not the predicted sound or housing vibration frequency.",
    formula: "Frequency = ring pin count × |input rpm| / 60",
},
  "Orbital force per disc": {
    meaning: "Inertial force from one disc centre orbiting the main shaft axis.",
    increase: "Higher support load; speed has a squared effect.",
    decrease: "Lower inertial support load.",
    caution: "The discs cancel ideal net force but can leave a rocking couple. This force is separate from static contact loads.",
    formula: "Force = disc mass × eccentricity × input angular speed²",
    diagram: "eccentricity",
},
  "Ideal rocking couple": {
    meaning: "Moment caused by equal opposite orbital forces acting at different axial positions.",
    increase: "More rotating moment for the shaft supports to resist.",
    decrease: "Less rotating moment.",
    caution: "Two discs can cancel net force while retaining this couple. Shaft deflection is not solved.",
    formula: "Couple = orbital force × (disc thickness + gap)",
    diagram: "stack",
},
  "Input torque ripple": {
    meaning: "Peak-to-peak variation of estimated running input torque as a percentage of its mean.",
    increase: "Less uniform calculated torque demand.",
    decrease: "Smoother calculated torque demand.",
    caution: "Only modelled losses create ripple here. Print errors, motor cogging and elastic transmission error are excluded.",
},
  "Torque closure residual": {
    meaning: "Difference between imposed disc torque and the calculated sum of contact moments.",
    increase: "A large residual indicates a calculation balance error.",
    decrease: "Near-zero residual confirms arithmetic torque balance.",
    caution: "A small residual does not validate the assumed force sharing or physical hardware.",
},
  "Mechanism explorer": {
    meaning: "Two discs orbit 180° apart while driving one slow output carrier.",
    caution: "Bearing and support details in 3D are schematic; housing fit and collisions are not verified.",
},
  'Input shaft angle': phase,
  "Playback speed": {
    meaning: "Speed of the on-screen animation only.",
    increase: "Faster animation; no change in calculated rpm, power or loads.",
    decrease: "Slower animation for inspection.",
    caution: "Change Input speed to alter the physical operating point.",
},
  "Cycle resolution": {
    meaning: "Phase intervals used for the input-turn plot and full-repeat averaging.",
    increase: "More samples can reveal narrower peaks, until the 8,192-sample averaging cap.",
    decrease: "Faster calculation, but narrow peaks may be missed.",
    caution: "120 intervals give 121 plotted points. Raising requested resolution at the cap does not prove convergence.",
},
  'Pressure angle along the profile': {
    ...pressure,
    meaning: 'Pressure angle over one repeating lobe, plotted against its geometric parameter from 0% to 100%. This coordinate is not arc length, time or input shaft angle.',
  },
  'Contact load through one input turn': {
    ...force,
    meaning: 'Largest nominal ring or output contact force at each input phase from 0° to 360°. A single maximum can hide which contact family controls the result.',
  },
  'Ring and output loads through one input turn': {
    ...force,
    meaning: 'Separate maximum ring-contact and output-contact loads over one input revolution. Each curve shows the largest single contact on either disc at that phase.',
  },
  'Ring vs. output force': {
    ...force,
    meaning: 'Comparison of the largest individual ring and output contact loads. Output pins often dominate because fewer contacts act at a smaller pitch circle.',
  },
  'Ring-pin load distribution': {
    ...force,
    meaning: 'Nominal force at each numbered ring pin for the current phase, shown separately for discs A and B. Pin numbers are discrete locations, not a continuous distance.',
  },
  'Hertz contact pressure': {
    ...hertz,
    meaning: 'Estimated peak Hertz pressure at each numbered ring contact, separately for the two discs at the current phase. A sharper contact can have higher pressure without having the largest force.',
  },
  "Signed profile curvature": {
    meaning: "Local bending of the disc edge: positive is convex, negative is concave.",
    increase: "Larger positive curvature means a sharper outward bend.",
    decrease: "More negative curvature means a tighter inward bend.",
    caution: "The x-axis is lobe parameter, not arc length. Neither sign means good or bad.",
    formula: "Local bend radius = 1 / |curvature|",
    diagram: "curvature",
},
  'Output pin loads': {
    ...force,
    meaning: 'Nominal normal load at each numbered output pin/hole contact for both discs at the current input phase.',
  },
  "Contact inspection": {
    meaning: "Per-ring-contact force, angle, moment arm, slip and Hertz estimate for disc A at the current phase.",
    caution: "Uses the same nominal force allocation as the charts, not a separate measurement.",
},
  "Pin": {
    meaning: "Number of a ring roller around the fixed housing, starting at 1.",
    caution: "A higher number means a different location, not a larger force or roller.",
},
  'Force, N': force,
  'Pressure angle, °': pressure,
  "Lever, mm": {
    meaning: "Perpendicular distance from the disc centre to the contact force line.",
    increase: "More torque from the same positive normal force.",
    decrease: "Less torque; zero gives no turning moment. Negative acts in the opposite direction.",
    caution: "Not the centre-to-contact radius. Only positive-lever contacts receive load in this model.",
    formula: "Contact torque = force × lever",
},
  "Slip, m/s": {
    meaning: "Relative surface speed at a ring contact, assuming the ring pin does not spin.",
    increase: "More calculated sliding loss at the same force.",
    decrease: "Less calculated sliding loss.",
    caution: "A freely rotating bearing race has a different surface speed. Its spin and internal drag are not solved.",
},
  'Hertz p₀, MPa': hertz,
  "Half-width, mm": {
    meaning: "Half the calculated Hertz contact width, measured across the direction of motion.",
    increase: "Wider contact patch; lower peak pressure at unchanged force and axial length.",
    decrease: "Narrower contact patch; higher peak pressure.",
    caution: "The axial contact length is separate. Large patches in soft plastic can violate the Hertz approximation.",
    formula: "Full transverse contact width = 2 × half-width",
},
  'Efficiency vs. output load': {
    ...efficiency,
    meaning: 'Estimated running efficiency as imposed output torque changes while input rpm, geometry and all loss coefficients stay fixed.',
    caution: 'The low-load rise follows the specified fixed drag terms. This is not a torque-capacity curve or measured efficiency map. Missing values represent undefined power ratios.',
  },
  'Efficiency vs. input speed': {
    ...efficiency,
    meaning: 'Estimated running efficiency as input speed magnitude changes at fixed output torque, geometry and loss coefficients.',
    caution: 'A nearly flat curve follows this particular loss law; it is not evidence that real efficiency is speed independent. Zero-speed power efficiency is undefined, and temperature is not solved.',
  },
  'Loss budget': {
    ...loss,
    meaning: 'Separate mean power-loss contributions from the chosen ring, output, eccentric-bearing, seal and churning models. The bar lengths show shares of total modelled loss.',
  },
  'Input torque through one input turn': {
    ...inputTorque,
    meaning: 'Estimated running input torque at each input angle over one revolution. The graph includes the specified loss model at a fixed output load.',
  },
  "Motion & balance": {
    meaning: "Ideal motion, disc inertia loads and checks of nominal force balance.",
    caution: "Mass mismatch, shaft flexibility and motor excitation can still cause vibration.",
},
  "Study variable": {
    meaning: "The single input varied in the parameter sweep; other inputs stay fixed.",
    caution: "This compares trade-offs; it does not optimize or rate the gearbox. Invalid points leave gaps.",
},
  "Sweep start": {
    meaning: "First parameter value in the sweep, in the displayed units.",
    increase: "Moves the start upward and narrows the range if the end is unchanged.",
    decrease: "Extends the range toward smaller values.",
    caution: "Must be positive and below the end. Each sampled design is checked.",
},
  "Sweep end": {
    meaning: "Last parameter value in the sweep, in the displayed units.",
    increase: "Extends the range toward larger values.",
    decrease: "Narrows the range if the start is unchanged.",
    caution: "Some values may fail geometry checks. Rejected points are not interpolated.",
},
  "Reproduce this study": {
    meaning: "Downloads the sampled results and fixed inputs needed to repeat the study.",
    caution: "Results retain the same model assumptions and sampling limits.",
},
  "Study geometry checks": {
    meaning: "Which sampled designs pass profile, overlap and remaining-material checks.",
    caution: "Passing geometry does not establish strength, bearing life or printing accuracy.",
},
  "Geometry & mass properties": {
    meaning: "Dimensions, area, mass and inertia of the ideal discs and their stack.",
    caution: "Assumes solid, uniform material. Housing, fasteners, hubs and print defects are excluded.",
},
  "Operating point & sampled cycle": {
    meaning: "Power and nominal loads for the imposed speed and torque, with sampled cycle means and peaks.",
    caution: "Peaks can lie between samples. More samples do not supply missing bearing or compliance physics.",
},
  "Profile export tolerance": {
    meaning: "Maximum allowed geometric deviation from the calculated profile. DXF and Fusion use smooth splines; SVG uses straight segments.",
    increase: "Simpler curves and smaller files, but a less accurate profile.",
    decrease: "Closer approximation with more spline control points and larger files; the outline remains one curve.",
    caution: "0.001 mm = 1 micron; 0.0025 mm = 2.5 microns. Error can be inward or outward, so this does not add a predictable clearance. Export is disabled if its accuracy cannot be certified within the software complexity limit; that alone does not mean the gear is invalid.",
},
  "Disc to export": {
    meaning: "Chooses A or B for the individual SVG and profile CSV downloads.",
    caution: "It does not change the four part-specific DXF files or the Fusion script. Keep each disc profile with its own indexed holes.",
},
  "Complete drawing preview": {
    meaning: "Shows all four part groups at zero input angle. The separated view spreads them apart for inspection.",
    caution: "DXFs always keep the common assembly origin. The preview layout affects only the preview and its SVG download, not the separate DXF files.",
},
  "Separate DXF files": {
    meaning: "Four files: Disc A with holes, Disc B with holes, all ring rollers and all output pins. The ZIP contains these files and import instructions.",
    caution: "Import each file into its own sketch in millimetres, at zero insertion offset. Each disc has one closed SPLINE outline plus exact CIRCLE holes. Do not explode the spline into lines.",
},
  "Fusion smooth closed splines": {
    meaning: "Imports the same closed cubic spline as DXF, fixed in the sketch to avoid a large fit-point solve. Holes are circles; both pin patterns get separate sketches.",
    caution: "Regenerate the export to change the fixed outline. Native curve fidelity and closed regions are checked. Import does not extrude or save automatically.",
},
  "Import and extrude in Fusion": {
    meaning: "Extract the ZIP, insert each part DXF into its own sketch in millimetres at zero offset, then extrude each disc separately. Both formats retain smooth spline outlines.",
    caution: "Roller circles specify contact ODs and centres; bearing interiors and axial parts need separate CAD detail.",
},
  'Ring contact': { ...loss, meaning: 'Mean sliding loss assigned to contacts between the disc profiles and nonspinning ring pins.' },
  'Output pins': { ...loss, meaning: 'Mean sliding loss assigned to the output pin/hole contacts using the current carrier-tied pin surface assumption.' },
  'Eccentric bearings': { ...loss, meaning: 'Mean loss from the approximate eccentric-bearing friction torque and relative bearing angular speed.' },
  'Input seals': { ...loss, meaning: 'Mean power loss from the specified constant input seal-drag torque.' },
  'Churning': { ...loss, meaning: 'Empirical lubricant-drag loss computed as the churning coefficient times absolute input angular speed cubed.' },
};

// Calculation-register aliases use their property names as well as rendered labels.
const geometryHelp: Record<string, HelpContent> = {
  lobes: RESULT_HELP['Disc lobes / ring pins'],
  ratio,
  shortening: RESULT_HELP['Shortening coefficient λ'],
  outputHoleRadius: RESULT_HELP['Output hole diameter'],
  minRadius: {
    meaning: 'Smallest distance from the disc centre to its outer profile; twice this value is the disc root diameter.',
    caution: 'This envelope does not include the eccentric motion of the disc centre. It is not a curvature radius.',
  },
  maxRadius: RESULT_HELP['Disc outside diameter'],
  outerDiameter: RESULT_HELP['Disc outside diameter'],
  ringOuterDiameter: {
    meaning: 'Outside envelope of the ring rollers: ring pitch diameter plus roller diameter.',
    increase: 'Requires more radial packaging space.',
    decrease: 'Reduces the roller envelope, but may crowd contacts or reduce geometric margins.',
    caution: 'Housing wall thickness, fasteners and support clearances are additional and are not included.',
  },
  area: {
    meaning: 'Net planar area of one disc profile after subtracting its central bore and output holes.',
    increase: 'Raises solid disc volume and mass at unchanged thickness and density.',
    decrease: 'Reduces solid mass, but may remove material from important load paths.',
    caution: 'Area alone does not establish strength. The location and shape of the remaining material matter.',
  },
  grossArea: { meaning: 'Area enclosed by the outer disc profile before subtracting the bore or output holes.', caution: 'This is not the net amount of material; use net area or volume for mass.' },
  perimeter: { meaning: 'Length of the outer disc profile only, integrated from the analytic curve.', caution: 'Bore and output-hole circumferences are excluded. A longer perimeter is not a strength or efficiency measure.' },
  volume: { meaning: 'Net area times one disc thickness, assuming a solid homogeneous disc.', increase: 'Raises mass at fixed density.', decrease: 'Reduces mass at fixed density.', caution: 'Internal infill and added hubs are not modelled.' },
  massPerDisc: RESULT_HELP['Mass per disc'],
  polarInertia: {
    meaning: 'Mass moment of inertia of one disc about its own centre, accounting for the bore and indexed output holes.',
    increase: 'Requires more torque for a given angular acceleration and can affect transient response.',
    decrease: 'Reduces that rotational inertia contribution.',
    caution: 'This is not total gearbox inertia referred to a shaft. The model does not solve acceleration or the motor inertia reflected through the ratio.',
  },
  minCurvatureRadius: minimumRadius,
  minOffsetFactor: margin,
  minLigament: ligament,
  boreLigament: { ...ligament, meaning: 'Minimum nominal distance from the central bore to the outer disc profile, without treating output holes as part of this particular check.' },
  holeBoreLigament: { ...ligament, meaning: 'Remaining material between an output hole and the central bore.' },
  holeHoleLigament: { ...ligament, meaning: 'Remaining material between neighbouring output holes.' },
  outerHoleLigament: { ...ligament, meaning: 'Minimum checked distance between an output hole edge and the outer disc profile, across both indexed disc patterns.' },
  pressureMin: RESULT_HELP['Minimum profile pressure angle'],
  pressureMax: pressure,
  stackThickness: RESULT_HELP['Two-disc stack'],
};
for (const [key, content] of Object.entries(geometryHelp)) {
  RESULT_HELP[key] = content;
  RESULT_HELP[key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())] = content;
}
Object.assign(RESULT_HELP, {
  'Disc root diameter': geometryHelp.minRadius,
  'Minimum profile diameter': {
    ...geometryHelp.minRadius,
    meaning: 'Twice the smallest distance from the moving disc centre to its outer profile. This is the diameter of the largest centre-aligned circle wholly inside the outer boundary, before subtracting holes.',
  },
  'Maximum profile diameter': RESULT_HELP['Disc outside diameter'],
  'Minimum offset factor': margin,
  'Ring outside envelope diameter': geometryHelp.ringOuterDiameter,
  'Net disc area': geometryHelp.area,
  'Gross disc area': geometryHelp.grossArea,
  'Outer profile perimeter': geometryHelp.perimeter,
  'Disc volume': geometryHelp.volume,
  'Disc polar inertia': geometryHelp.polarInertia,
  'Hole-to-bore ligament': geometryHelp.holeBoreLigament,
  'Hole-to-hole ligament': geometryHelp.holeHoleLigament,
  'Hole-to-profile ligament': geometryHelp.outerHoleLigament,
  'Output power': RESULT_HELP['Output mechanical power'],
  'Rocking couple': RESULT_HELP['Ideal rocking couple'],
  'Loaded pressure angle minimum': RESULT_HELP['Loaded pressure range'],
  'Loaded pressure angle maximum': RESULT_HELP['Loaded pressure range'],
});
for (const meta of Object.values(PARAMETER_META)) {
  RESULT_HELP[meta.label] ??= meta.help;
}
