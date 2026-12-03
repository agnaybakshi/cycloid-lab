import { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize, Layers, Crosshair } from 'lucide-react';
import { sampleProfile, type Params, type Snapshot } from './model';

const TAU=Math.PI*2,deg=(r:number)=>r*180/Math.PI;
export default function Viewport({p,snapshot}: {p:Params;snapshot:Snapshot}) {
  const [showA,setShowA]=useState(true),[showB,setShowB]=useState(true),[guides,setGuides]=useState(true),[forces,setForces]=useState(false),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
  const drag=useRef<{x:number;y:number;px:number;py:number}|null>(null);
  const points=useMemo(()=>sampleProfile(p,Math.max(1200,p.N*50)),[p]);
  const outline=useMemo(()=>points.map((q,i)=>`${i?'L':'M'}${q.x},${q.y}`).join(' ')+'Z',[points]);
  const rr=p.outputPinRadius+p.e+p.outputClearance;
  const circlePath=(x:number,y:number,r:number)=>`M${x+r},${y}a${r},${r} 0 1 0 ${-2*r},0a${r},${r} 0 1 0 ${2*r},0Z`;
  const size=(p.R+p.rollerRadius)*2.45/zoom;
  const colors=['#13998f','#e98c61'];
  return <div className="viewport-shell"><div className="view-label"><span className="live-dot"/> FIXED RING · PLAN VIEW <span className="view-unit">mm</span></div>
    <svg className="gear-view" viewBox={`${-size/2+pan.x} ${-size/2+pan.y} ${size} ${size}`} role="img" aria-label="Animated two-phase cycloidal reducer, disc A teal and disc B amber" onWheel={e=>setZoom(z=>Math.max(.6,Math.min(3,z*(e.deltaY<0?1.08:.92))))} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y};}} onPointerMove={e=>{if(drag.current){const bounds=e.currentTarget.getBoundingClientRect();const k=size/Math.min(bounds.width,bounds.height);setPan({x:drag.current.px-(e.clientX-drag.current.x)*k,y:drag.current.py-(e.clientY-drag.current.y)*k});}}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
      <defs><pattern id="smallgrid" width={p.R/5} height={p.R/5} patternUnits="userSpaceOnUse"><circle r={p.R*.002} fill="#b6c4c6"/></pattern></defs>
      <rect x={-size*3} y={-size*3} width={size*6} height={size*6} fill="url(#smallgrid)"/>
      <g transform="scale(1,-1)">
      <circle r={p.R+p.rollerRadius*1.8} fill="#e1e7e7" stroke="#c5cfd0" strokeWidth={p.R*.008}/><circle r={p.R-p.rollerRadius*.6} fill="#f8fafa"/>
      {guides&&<g fill="none" stroke="#b1c0c3" strokeWidth={p.R*.006} strokeDasharray={`${p.R*.04} ${p.R*.04}`}><circle r={p.R}/><circle r={p.outputPitchRadius}/><path d={`M${-p.R*1.15} 0H${p.R*1.15}M0 ${-p.R*1.15}V${p.R*1.15}`}/></g>}
      {[1,0].map(di=>{const disc=snapshot.discs[di];if(di===0?!showA:!showB)return null;const holes=Array.from({length:p.outputCount},(_,j)=>{const t=TAU*j/p.outputCount+disc.localHolePhase;return circlePath(p.outputPitchRadius*Math.cos(t),p.outputPitchRadius*Math.sin(t),rr);}).join(' ');return <g key={di} transform={`translate(${disc.center.x} ${disc.center.y}) rotate(${deg(disc.rotation)})`}><path d={`${outline} ${circlePath(0,0,p.boreRadius)} ${holes}`} fill={colors[di]} fillOpacity={di===0?.58:.4} fillRule="evenodd" stroke={colors[di]} strokeWidth={p.R*.012}/><line x1={p.boreRadius} x2={p.R-p.rollerRadius-p.e} y1="0" y2="0" stroke={colors[di]} strokeWidth={p.R*.012} strokeDasharray={`${p.R*.025} ${p.R*.025}`}/></g>;})}
      {Array.from({length:p.N},(_,i)=>{const a=TAU*i/p.N,x=p.R*Math.cos(a),y=p.R*Math.sin(a);return <g key={i}><circle cx={x} cy={y} r={p.rollerRadius} fill="#526367" stroke="#263b40" strokeWidth={p.R*.007}/><circle cx={x} cy={y} r={p.rollerRadius*.38} fill="#d9e1e2"/>{guides&&i%Math.max(1,Math.floor(p.N/20))===0&&<text transform={`translate(${(p.R+p.rollerRadius*2.9)*Math.cos(a)},${(p.R+p.rollerRadius*2.9)*Math.sin(a)}) scale(1,-1)`} textAnchor="middle" dominantBaseline="middle" fontSize={p.R*.052} fill="#7a8a8f">{i+1}</text>}</g>;})}
      {Array.from({length:p.outputCount},(_,i)=>{const a=TAU*i/p.outputCount+snapshot.outputAngle;return <g key={i}><circle cx={p.outputPitchRadius*Math.cos(a)} cy={p.outputPitchRadius*Math.sin(a)} r={p.outputPinRadius} fill="#edf1f2" stroke="#4c6065" strokeWidth={p.R*.015}/><circle cx={p.outputPitchRadius*Math.cos(a)} cy={p.outputPitchRadius*Math.sin(a)} r={p.outputPinRadius*.4} fill="#6e8186"/></g>;})}
      <circle r={Math.max(p.boreRadius*.25,p.e*1.3)} fill="#344d53" stroke="white" strokeWidth={p.R*.01}/>
      {snapshot.discs.map((d,i)=><g key={i}><line x1="0" y1="0" x2={d.center.x} y2={d.center.y} stroke={colors[i]} strokeWidth={p.R*.035}/><circle cx={d.center.x} cy={d.center.y} r={p.R*.02} fill={colors[i]} stroke="white" strokeWidth={p.R*.009}/></g>)}
      {forces&&snapshot.contacts.filter(c=>c.force>0&&((c.disc===0&&showA)||(c.disc===1&&showB))).map(c=>{const scale=p.R*.35*c.force/(snapshot.maxForce||1);return <g key={`${c.disc}-${c.pin}`}><line x1={c.point.x} y1={c.point.y} x2={c.point.x-c.normal.x*scale} y2={c.point.y-c.normal.y*scale} stroke={colors[c.disc]} strokeWidth={p.R*.014}/><circle cx={c.point.x} cy={c.point.y} r={p.R*.016} fill={colors[c.disc]}/></g>;})}
      </g>
    </svg>
    <div className="viewport-tools"><div className="tool-cluster"><button aria-label="Zoom in" title="Zoom in" onClick={()=>setZoom(z=>Math.min(3,z*1.2))}><ZoomIn size={17}/></button><button aria-label="Zoom out" title="Zoom out" onClick={()=>setZoom(z=>Math.max(.6,z/1.2))}><ZoomOut size={17}/></button><button aria-label="Fit view" title="Fit view" onClick={()=>{setZoom(1);setPan({x:0,y:0});}}><Maximize size={16}/></button></div><div className="tool-cluster"><button className={guides?'selected':''} title="Construction guides" aria-label="Toggle construction guides" aria-pressed={guides} onClick={()=>setGuides(v=>!v)}><Crosshair size={17}/></button><button className={forces?'selected':''} title="Contact force overlay" aria-label="Toggle contact forces" aria-pressed={forces} onClick={()=>setForces(v=>!v)}><Layers size={17}/></button></div></div>
    <div className="phase-legend"><button className={!showA?'muted':''} aria-pressed={showA} onClick={()=>setShowA(v=>!v)}><i style={{background:colors[0]}}/> Disc A <small>0°</small></button><button className={!showB?'muted':''} aria-pressed={showB} onClick={()=>setShowB(v=>!v)}><i style={{background:colors[1]}}/> Disc B <small>180°</small></button><span>Drag to pan · Scroll to zoom</span></div>
  </div>;
}
