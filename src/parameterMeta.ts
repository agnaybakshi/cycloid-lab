import type { Params } from './model';

/** User-facing explanations. Directions are trade-offs, not design approval. */
export interface HelpContent {
  meaning: string;
  increase?: string;
  decrease?: string;
  caution?: string;
  formula?: string;
  diagram?: HelpDiagramKind;
}
export type HelpDiagramKind = 'ringPitch' | 'ringRoller' | 'eccentricity' | 'stack' | 'bore' | 'profileRelief' | 'outputPitch' | 'outputHole' | 'pressureAngle' | 'curvature' | 'ligament' | 'backlash';

export interface ParameterMeta {
  label: string;
  unit: string;
  step: number;
  /** Multiply the stored value by this factor for display; the model keeps radii. */
  displayScale: number;
  help: HelpContent;
}

export const PARAMETER_META: Record<keyof Params, ParameterMeta> = {
  N: {
    label: 'Ring pin count', unit: 'pins', step: 1, displayScale: 1,
    help: {
      meaning: "Number of fixed ring rollers. Each disc has one fewer lobe.",
      increase: "More reduction, slower output and less space between rollers.",
      decrease: "Less reduction, faster output and more space between rollers.",
      caution: "This count sets the ratio; output pin count does not. There are always two discs.",
      formula: "Reduction = (ring pin count − 1) : 1",
      diagram: "ringPitch",
    },
  },
  R: {
    label: 'Ring pitch diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Diameter through the fixed ring roller centres, across the main shaft axis.",
      increase: "Larger gearbox; more roller spacing and a higher eccentricity limit.",
      decrease: "Smaller gearbox; rollers become crowded and the cusp limit falls.",
      caution: "Measure centre to centre across opposite rollers, not the housing outside diameter.",
      diagram: "ringPitch",
    },
  },
  rollerRadius: {
    label: 'Ring roller diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Outside diameter of the bearing or roller touching the cycloid edge.",
      increase: "Less roller spacing, a smaller disc outline and a lower eccentricity limit.",
      decrease: "More roller spacing and a higher eccentricity limit.",
      caution: "Use the actual bearing OD. Bore diameter and load rating are separate specifications.",
      diagram: "ringRoller",
    },
  },
  e: {
    label: 'Eccentricity', unit: 'mm', step: .001, displayScale: 1,
    help: {
      meaning: "Offset from the main shaft axis to each disc centre. The two offsets point 180° apart.",
      increase: "More wobble and larger output holes; usually lower pressure angle but sharper lobes.",
      decrease: "Less wobble and rounder lobes; usually higher pressure angle and contact forces.",
      caution: "Stay below the displayed roller-dependent cusp limit. Bigger is not automatically better.",
      diagram: "eccentricity",
    },
  },
  discThickness: {
    label: 'Disc thickness', unit: 'mm', step: .001, displayScale: 1,
    help: {
      meaning: "Axial thickness of one disc. Both discs use this value.",
      increase: "More mass and assumed contact length; lower calculated contact pressure.",
      decrease: "Lighter, shorter assembly; higher calculated contact pressure.",
      caution: "Usable contact length cannot exceed bearing width. Stacked bearings may share load unevenly.",
      formula: "Stack length = 2 × thickness + gap",
      diagram: "stack",
    },
  },
  discGap: {
    label: 'Inter-disc gap', unit: 'mm', step: .001, displayScale: 1,
    help: {
      meaning: "Axial space between the facing surfaces of the two discs.",
      increase: "More face clearance, a longer stack and a larger orbital rocking couple.",
      decrease: "Shorter stack, but less room for face runout or warped prints.",
      caution: "This changes axial spacing only. Face rubbing is not simulated.",
      diagram: "stack",
    },
  },
  boreRadius: {
    label: 'Disc bore diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Diameter of the hole at each disc centre, normally seating the eccentric bearing.",
      increase: "More bearing space; less material between the bore and output holes.",
      decrease: "More remaining material; less space for the eccentric bearing.",
      caution: "Set the bearing-seat fit separately from output-hole running clearance.",
      diagram: "bore",
    },
  },
  profileClearance: {
    label: 'Normal profile relief', unit: 'mm', step: .001, displayScale: 1,
    help: {
      meaning: "Material removed perpendicular to the cycloid edge to clear the ring rollers.",
      increase: "More contact gap and lost motion; sharper convex regions and a lower cusp limit.",
      decrease: "Tighter contact with less allowance for print and assembly error.",
      caution: "One-sided offset, not diameter reduction. Forces still use nominal contact geometry.",
      diagram: "profileRelief",
    },
  },
  outputCount: {
    label: 'Output pin count', unit: 'pins', step: 1, displayScale: 1,
    help: {
      meaning: "Number of output rollers passing through the larger holes in each disc.",
      increase: "More possible load-sharing contacts, but more holes and thinner webs between them.",
      decrease: "Fewer parts and holes; higher load on each remaining contact.",
      caution: "Does not change reduction ratio. Real load sharing depends on fit and stiffness.",
      diagram: "outputPitch",
    },
  },
  outputPitchRadius: {
    label: 'Output pitch diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Diameter through the output roller centres around the main shaft axis.",
      increase: "Longer torque arm, lower output-pin loads and less angular play for the same extra gap; holes move outward.",
      decrease: "Shorter torque arm, higher loads and more angular play for the same extra gap; holes move inward.",
      caution: "Check remaining material on both sides of the holes.",
      diagram: "outputPitch",
    },
  },
  outputPinRadius: {
    label: 'Output roller diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Outside diameter of the output bearing or pin touching a cycloid hole.",
      increase: "Requires a larger output hole for the same eccentricity and clearance.",
      decrease: "Allows a smaller hole and more surrounding disc material.",
      caution: "For a bearing, enter its OD, not its shaft diameter. OD does not determine load rating.",
      diagram: "outputHole",
    },
  },
  outputClearance: {
    label: 'Extra output radial clearance', unit: 'mm', step: .001, displayScale: 1,
    help: {
      meaning: "Extra one-sided gap beyond the movement already required by eccentricity.",
      increase: "Larger holes, more lost motion and less remaining disc material.",
      decrease: "Tighter engagement, with more risk of binding from size or position errors.",
      caution: "Zero removes only the extra gap; the required 2e diameter allowance remains. Backlash is estimated separately; forces still use nominal contacts.",
      formula: "Hole Ø = roller Ø + 2 × eccentricity + 2 × extra gap",
      diagram: "outputHole",
    },
  },
  rpm: {
    label: 'Input speed', unit: 'rpm', step: 50, displayScale: 1,
    help: {
      meaning: "Physical speed of the eccentric input shaft. Negative reverses rotation.",
      increase: "Higher speed magnitude gives faster output. Orbital force grows with speed squared.",
      decrease: "Slower output and lower speed-dependent losses. Zero-speed efficiency is undefined.",
      caution: "Animation speed is separate. Reversing speed is not a backdrive calculation.",
      formula: "Output rpm = −input rpm / (ring pin count − 1)",
    },
  },
  outputTorque: {
    label: 'Output load torque', unit: 'N·m', step: 1, displayScale: 1,
    help: {
      meaning: "Torque demanded at the slow output shaft; this is the load being tested.",
      increase: "Contact forces rise proportionally; Hertz pressure rises with the square root of load.",
      decrease: "Lower part loads, though fixed drag can reduce the efficiency percentage.",
      caution: "This is not a torque rating. The simulator does not establish hardware survival.",
    },
  },
  phaseLoadShare: {
    label: 'Disc A load fraction', unit: '', step: .05, displayScale: 1,
    help: {
      meaning: "Share of output torque assigned to disc A. A value of 0.500 splits torque equally.",
      increase: "More load on A and less on B.",
      decrease: "Less load on A and more on B.",
      caution: "An assumed split, not a prediction. Unequal fits can prevent a 50/50 split.",
      formula: "Disc B fraction = 1 − Disc A fraction",
    },
  },
  youngDisc: {
    label: 'Disc Young modulus', unit: 'MPa', step: 100, displayScale: 1,
    help: {
      meaning: "Elastic stiffness of the disc material, used in the contact-pressure calculation.",
      increase: "Narrower elastic contact patch and higher calculated peak pressure.",
      decrease: "Wider elastic contact patch and lower calculated pressure.",
      caution: "Stiffness is not strength. Plastic yielding, creep and printed layer effects are excluded.",
    },
  },
  youngPin: {
    label: 'Roller Young modulus', unit: 'MPa', step: 1000, displayScale: 1,
    help: {
      meaning: "Elastic stiffness of the material at both ring and output roller surfaces.",
      increase: "Higher peak pressure, with little effect if the disc is much softer.",
      decrease: "Wider calculated contact patch and lower peak pressure.",
      caution: "Use material data. This does not model internal balls and raceways.",
    },
  },
  poissonDisc: {
    label: 'Disc Poisson ratio', unit: '', step: .01, displayScale: 1,
    help: {
      meaning: "Lateral contraction divided by axial stretching for the disc material.",
      increase: "For a nonnegative Poisson ratio below 0.5, slightly raises contact stiffness and pressure.",
      decrease: "For a nonnegative ratio, slightly lowers contact stiffness and pressure.",
      caution: "Use measured material data, not a value tuned to improve the result.",
      formula: "Disc contribution to 1/E* = (1 − ν²) / E",
    },
  },
  poissonPin: {
    label: 'Roller Poisson ratio', unit: '', step: .01, displayScale: 1,
    help: {
      meaning: "Lateral contraction ratio of the roller material, shared by both roller families.",
      increase: "For a nonnegative Poisson ratio below 0.5, slightly raises contact stiffness and pressure.",
      decrease: "For a nonnegative ratio, slightly lowers contact stiffness and pressure.",
      caution: "Use the roller material value; it is not a bearing assembly stiffness.",
      formula: "Roller contribution to 1/E* = (1 − ν²) / E",
    },
  },
  density: {
    label: 'Disc density', unit: 'kg/m³', step: 100, displayScale: 1,
    help: {
      meaning: "Mass per unit volume of disc material. It sets solid disc mass and inertia.",
      increase: "Proportionally higher mass, inertia, orbital force and rocking couple.",
      decrease: "Proportionally lower mass and inertia at unchanged geometry.",
      caution: "Use PLA/ABS data for a print, not steel density. Density alone does not model infill strength.",
    },
  },
  frictionRing: {
    label: 'Ring sliding coefficient', unit: '', step: .005, displayScale: 1,
    help: {
      meaning: "Assumed sliding friction coefficient between the disc edge and fixed ring pins.",
      increase: "More ring-contact loss, higher input torque and lower estimated efficiency.",
      decrease: "Less assumed loss and higher estimated efficiency.",
      caution: "Free-spinning bearing races need a rolling/bearing-drag model; this coefficient does not provide one.",
      formula: "Loss = coefficient × normal force × slip speed",
    },
  },
  frictionOutput: {
    label: 'Output sliding coefficient', unit: '', step: .005, displayScale: 1,
    help: {
      meaning: "Assumed sliding coefficient between each output pin and its disc hole.",
      increase: "More output-contact loss and lower estimated efficiency.",
      decrease: "Less assumed loss and higher estimated efficiency.",
      caution: "The pin surface follows the carrier here. Independent bearing-race rotation is not solved.",
      formula: "Loss = coefficient × normal force × slip speed",
    },
  },
  bearingFriction: {
    label: 'Bearing friction coefficient', unit: '', step: .001, displayScale: 1,
    help: {
      meaning: "Coefficient used to estimate drag in each eccentric support bearing.",
      increase: "More bearing loss and higher required input torque.",
      decrease: "Less assumed bearing loss.",
      caution: "Use a measured or justified value. This law excludes preload and starting torque.",
      formula: "Drag torque = coefficient × reaction × effective friction diameter / 2",
    },
  },
  bearingRadius: {
    label: 'Effective friction diameter', unit: 'mm', step: .001, displayScale: 2,
    help: {
      meaning: "Twice the friction lever arm used in the eccentric-bearing drag model.",
      increase: "Proportionally more assumed bearing drag at unchanged reaction and coefficient.",
      decrease: "Proportionally less assumed bearing drag.",
      caution: "This is not automatically the bearing OD or bore. It needs a justified friction model.",
      formula: "Drag torque = coefficient × reaction × this diameter / 2",
    },
  },
  sealTorque: {
    label: 'Input seal drag torque', unit: 'N·m', step: .005, displayScale: 1,
    help: {
      meaning: "Assumed constant torque resisting the input shaft due to seals or assigned drag.",
      increase: "More input torque and lower efficiency, especially at light loads.",
      decrease: "Less fixed drag and better estimated light-load efficiency.",
      caution: "Avoid counting the same drag twice. Running drag does not establish breakaway torque.",
      formula: "Seal loss = drag torque × |input angular speed|",
    },
  },
  churningCoeff: {
    label: 'Churning coefficient', unit: 'W/(rad/s)³', step: .000001, displayScale: 1,
    help: {
      meaning: "Empirical scale factor for the assumed lubricant-stirring power loss.",
      increase: "More high-speed loss and lower estimated efficiency.",
      decrease: "Less assumed lubricant loss; zero omits this term.",
      caution: "Not a universal grease or oil property. Temperature and lubricant flow are not solved.",
      formula: "Churning loss = coefficient × |input angular speed|³",
    },
  },
};

export function toDisplayValue(key: keyof Params, value: number): number {
  return value * PARAMETER_META[key].displayScale;
}

export function fromDisplayValue(key: keyof Params, value: number): number {
  return value / PARAMETER_META[key].displayScale;
}
