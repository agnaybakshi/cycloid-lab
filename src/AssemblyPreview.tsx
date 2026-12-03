import { useId } from 'react';
import type { AssemblyDrawing } from './export';

const colors: Record<string, string> = { DISC_A: '#087e76', DISC_B: '#d17239', RING_ROLLERS: '#526970', OUTPUT_PINS: '#6255a1' };
const labels: Record<string, string> = { DISC_A: 'Disc A', DISC_B: 'Disc B', RING_ROLLERS: 'Ring rollers', OUTPUT_PINS: 'Output pins' };

/** Uses the exact scene used by the DXF exporter; no independent display geometry. */
export function AssemblyPreview({ drawing }: { drawing: AssemblyDrawing }) {
  const id = useId();
  const width = drawing.bounds.max.x - drawing.bounds.min.x;
  const height = drawing.bounds.max.y - drawing.bounds.min.y;
  const padding = Math.max(3, Math.max(width, height) * .055);
  const counts = drawing.placements.map(({ layer }) => ({ layer, count: layer.startsWith('DISC_') ? 1 : drawing.entities.filter(e => e.layer === layer).length }));
  return <div className="assembly-export-preview">
    <svg viewBox={`${drawing.bounds.min.x-padding} ${-drawing.bounds.max.y-padding} ${width+2*padding} ${height+2*padding}`}
      role="img" aria-labelledby={`${id}-title ${id}-description`}>
      <title id={`${id}-title`}>{drawing.layout === 'assembly' ? 'Complete two-disc assembly at zero input angle' : 'Separated component groups for individual extrusion'}</title>
      <desc id={`${id}-description`}>The same geometry as the exported file: two closed disc outlines with bores and output holes, all ring rollers, and all output pins. Colours distinguish the four component layers.</desc>
      <g transform="scale(1 -1)" fill="none">
        {drawing.entities.map((entity,index) => entity.kind === 'circle'
          ? <circle key={index} data-layer={entity.layer} cx={entity.center.x} cy={entity.center.y} r={entity.radius} stroke={colors[entity.layer]} strokeWidth={1.2} vectorEffect="non-scaling-stroke"/>
          : <path key={index} data-layer={entity.layer} d={entity.points.map((point,i)=>`${i?'L':'M'}${point.x} ${point.y}`).join(' ')+' Z'} stroke={colors[entity.layer]} strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
        )}
      </g>
    </svg>
    <div className="export-layer-legend">{counts.map(({layer,count})=><span key={layer}><i style={{background:colors[layer]}}/>{labels[layer]} <b>× {count}</b></span>)}</div>
  </div>;
}
