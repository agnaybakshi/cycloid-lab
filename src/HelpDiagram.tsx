import { useId } from 'react';
import type { ReactNode } from 'react';
import type { Params } from './model';
import type { HelpDiagramKind } from './parameterMeta';

/** Values retain at least 3 decimal places; tiny nonzero gaps never display as zero. */
export function dimensionValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return value !== 0 && Math.abs(value) < .001 ? value.toPrecision(4) : value.toFixed(3);
}

const names: Record<HelpDiagramKind, string> = {
  ringPitch: 'Ring pitch diameter is measured through roller centres',
  ringRoller: 'Ring roller outside diameter',
  eccentricity: 'Opposing eccentric offsets from the main shaft axis',
  stack: 'Axial disc thickness and gap',
  bore: 'Central bore of one cycloidal disc',
  profileRelief: 'Normal relief removes material perpendicular to the edge',
  outputPitch: 'Output pitch diameter is measured through roller centres',
  outputHole: 'Output hole, roller, eccentric motion and extra gap',
  pressureAngle: 'Pressure angle between force normal and turning direction',
  curvature: 'Local bend radius is different from overall disc radius',
  ligament: 'Remaining material between the bore and an output hole',
  backlash: 'Full output angle between reverse and forward contact with the input held fixed',
};

export function HelpDiagram({ kind, params }: { kind: HelpDiagramKind; params?: Params | null }) {
  const id = useId().replace(/:/g, '');
  const value = (v: number | undefined, symbol: string) => v === undefined ? symbol : `${dimensionValue(v)} mm`;
  const p = params;
  const dim = (x1: number, x2: number, y: number, label: string) => <g className="help-dimension">
    <line x1={x1} x2={x2} y1={y} y2={y} markerStart={`url(#${id}-arrow)`} markerEnd={`url(#${id}-arrow)`}/>
    <line x1={x1} x2={x1} y1={y-8} y2={y+8}/><line x1={x2} x2={x2} y1={y-8} y2={y+8}/>
    <text x={(x1+x2)/2} y={y-10} textAnchor="middle">{label}</text>
  </g>;
  const centre = (x: number, y: number, label?: string) => <g className="help-centre"><path d={`M${x-5} ${y}h10 M${x} ${y-5}v10`}/>{label && <text x={x} y={y+19} textAnchor="middle">{label}</text>}</g>;
  const note = (lines: string[], x=305, y=74) => <text className="help-diagram-note" x={x} y={y}>{lines.map((line,i)=><tspan key={i} x={x} dy={i ? 21 : 0}>{line}</tspan>)}</text>;
  let graphic: ReactNode;
  switch (kind) {
    case 'ringPitch': {
      const count = p && p.N >= 3 && p.N <= 200 ? Math.round(p.N) : 16;
      const roller = p && p.R > 0 ? Math.max(3,Math.min(18,82*p.rollerRadius/p.R)) : 8;
      graphic = <><circle className="help-guide" cx={146} cy={132} r={82}/>{Array.from({length:count},(_,i)=>{
        const a=i*2*Math.PI/count; return <circle className="help-roller" key={i} cx={146+82*Math.cos(a)} cy={132+82*Math.sin(a)} r={roller}/>;
      })}{centre(146,132)}{dim(64,228,132,'Pitch Ø')}{note(['Through roller centres',value(p ? 2*p.R : undefined,'D ring'),`${p?.N ?? 'N'} ring rollers`])}</>;
      break;
    }
    case 'ringRoller':
      graphic = <><circle className="help-roller" cx={146} cy={132} r={73}/>{centre(146,132)}{dim(73,219,132,'Roller Ø')}{note(['Outside contact surface',value(p ? 2*p.rollerRadius : undefined,'D roller'),'Bearing bore is separate'])}</>;
      break;
    case 'eccentricity':
      graphic = <><circle className="help-guide" cx={146} cy={138} r={66}/><line className="help-guide" x1={55} x2={237} y1={138} y2={138}/>{centre(146,138,'Main axis')}{centre(212,138,'Disc A')}{centre(80,138,'Disc B')}{dim(146,212,92,'e')}{dim(80,146,206,'e')}{note(['One offset e',value(p?.e,'e'),'A and B oppose by 180°','Not a diameter'])}</>;
      break;
    case 'stack':
      graphic = <><rect className="help-disc" x={48} y={73} width={82} height={116}/><rect className="help-disc-b" x={161} y={73} width={82} height={116}/><text x={89} y={135} textAnchor="middle">A</text><text x={202} y={135} textAnchor="middle">B</text>{dim(48,130,54,'t')}{dim(161,243,54,'t')}{dim(130,161,213,'gap')}{note([`Thickness t: ${value(p?.discThickness,'t')}`,`Gap: ${value(p?.discGap,'g')}`,`Stack: ${value(p ? 2*p.discThickness+p.discGap : undefined,'2t + g')}`],280,94)}</>;
      break;
    case 'bore':
      graphic = <><circle className="help-disc" cx={146} cy={132} r={90}/><circle className="help-hole" cx={146} cy={132} r={34}/>{centre(146,132)}{dim(112,180,132,'Bore Ø')}{note(['At the moving disc centre',value(p ? 2*p.boreRadius : undefined,'D bore'),'Eccentric bearing seat'])}</>;
      break;
    case 'profileRelief':
      graphic = <><path className="help-disc" d="M45 209 V80 Q100 25 155 80 T265 80 V209 Z"/><path className="help-nominal" d="M45 64 Q100 9 155 64 T265 64"/><line className="help-dimension" x1={100} x2={100} y1={37} y2={53} markerStart={`url(#${id}-arrow)`} markerEnd={`url(#${id}-arrow)`}/><path className="help-leader" d="M100 43 L170 27 H265"/><text x={175} y={21}>Relief c</text><text x={150} y={158} textAnchor="middle">Disc material</text>{note(['Dashed: ideal edge','Solid: relieved edge',`Relief: ${value(p?.profileClearance,'c')}`,p?.profileClearance===0 ? 'At zero, edges coincide.' : 'Offset exaggerated.'],292,92)}</>;
      break;
    case 'outputPitch': {
      const count = p && p.outputCount >= 2 && p.outputCount <= 50 ? Math.round(p.outputCount) : 6;
      graphic = <><circle className="help-disc" cx={146} cy={132} r={95}/><circle className="help-guide" cx={146} cy={132} r={66}/>{Array.from({length:count},(_,i)=>{const a=i*2*Math.PI/count;return <circle className="help-roller" key={i} cx={146+66*Math.cos(a)} cy={132+66*Math.sin(a)} r={12}/>;})}{centre(146,132)}{dim(80,212,132,'Pitch Ø')}{note(['Through output centres',value(p ? 2*p.outputPitchRadius : undefined,'D output'),`${p?.outputCount ?? 'M'} output rollers`])}</>;
      break;
    }
    case 'outputHole': {
      const hole = p ? p.outputPinRadius+p.e+p.outputClearance : 3.5;
      const scale = hole > 0 ? 80/hole : 20;
      const roller = Math.max(5,Math.min(80,(p?.outputPinRadius ?? 2.5)*scale));
      const offset = Math.max(0,Math.min(70,(p?.e ?? .75)*scale));
      const cx=143, cy=137;
      graphic = <><circle className="help-hole" cx={cx} cy={cy} r={80}/><circle className="help-roller" cx={cx+offset} cy={cy} r={roller}/>{centre(cx,cy)}{centre(cx+offset,cy)}{dim(cx-80,cx+80,38,'Hole Ø')}{dim(cx+offset-roller,cx+offset+roller,236,'Roller Ø')}{note([`Hole: ${value(p ? 2*hole : undefined,'Dh')}`,`Roller: ${value(p ? 2*p.outputPinRadius : undefined,'Dr')}`,`Centre offset e: ${value(p?.e,'e')}`,`Extra gap: ${value(p?.outputClearance,'c')}`],283,89)}<path className="help-leader" d={`M${cx+offset/2} ${cy} V84 H280`}/><text x={150} y={78}>Centre offset e</text></>;
      break;
    }
    case 'pressureAngle':
      graphic = <><circle className="help-guide" cx={92} cy={153} r={64}/>{centre(92,153,'Disc centre')}<line className="help-leader" x1={92} x2={156} y1={153} y2={153}/><circle className="help-contact" cx={156} cy={153} r={4}/><line className="help-dimension" x1={156} x2={156} y1={153} y2={43} markerEnd={`url(#${id}-arrow)`}/><line className="help-normal" x1={156} x2={230} y1={153} y2={60} markerEnd={`url(#${id}-arrow)`}/><path className="help-angle" d="M156 118 A35 35 0 0 1 178 126"/><text x={169} y={113}>α</text><text x={100} y={28}>Turning direction</text><text x={216} y={48}>Normal</text>{note(['Angle α is between','the normal force line','and turning direction.','90° gives zero leverage.'],287,96)}</>;
      break;
    case 'curvature':
      graphic = <><path className="help-disc" d="M42 220 V128 A75 75 0 0 1 117 53 H157 A75 75 0 0 1 232 128 V220 Z"/><circle className="help-guide" cx={117} cy={128} r={75}/>{centre(117,128)}<line className="help-dimension" x1={117} x2={63.967} y1={128} y2={74.967} markerEnd={`url(#${id}-arrow)`}/><text x={83} y={116}>ρ</text>{note(['Local bend radius ρ','Curvature magnitude = 1/ρ','Smaller ρ = sharper edge','Not the disc’s overall size'])}</>;
      break;
    case 'ligament':
      graphic = <><rect className="help-disc" x={31} y={50} width={237} height={170} rx={30}/><circle className="help-hole" cx={95} cy={135} r={40}/><circle className="help-hole" cx={212} cy={135} r={31}/>{dim(135,181,135,'Web')}<text x={95} y={197} textAnchor="middle">Bore</text><text x={212} y={197} textAnchor="middle">Output hole</text>{note(['Remaining material',`Bore-to-hole:`,value(p ? p.outputPitchRadius-p.boreRadius-p.outputPinRadius-p.e-p.outputClearance : undefined,'web width'),'Positive does not prove strength'],287,83)}</>;
      break;
    case 'backlash':
      graphic = <><circle className="help-disc" cx={145} cy={150} r={70}/>{centre(145,150,'Output axis')}<path className="help-guide" d="M145 150 V42"/><path className="help-normal" d="M145 150 L95 63"/><path className="help-dimension" d="M145 150 L195 63"/><path className="help-angle" d="M105 81 A80 80 0 0 1 185 81" markerStart={`url(#${id}-arrow)`} markerEnd={`url(#${id}-arrow)`}/><text x={145} y={55} textAnchor="middle">Full backlash B</text><text x={46} y={45}>Reverse stop</text><text x={186} y={45}>Forward stop</text>{note(['Input held fixed','Output rocks stop to stop','B = upper − lower angle','One-sided angle is not B'],285,83)}<text x={145} y={242} textAnchor="middle">Clearance angle exaggerated</text></>;
      break;
  }
  return <figure className="help-figure"><svg viewBox="0 0 520 270" role="img" aria-labelledby={`${id}-title`}>
    <title id={`${id}-title`}>{names[kind]}</title>
    <defs><marker id={`${id}-arrow`} viewBox="0 0 8 8" refX={4} refY={4} markerWidth={5} markerHeight={5} orient="auto-start-reverse"><path d="M0 0L8 4L0 8Z" fill="currentColor"/></marker></defs>
    {graphic}
  </svg><figcaption>{kind === 'backlash' ? 'Shows the measurement convention.' : p ? 'Labels use your current design.' : 'Symbols identify the dimensions.'} Illustration not to scale.</figcaption></figure>;
}
