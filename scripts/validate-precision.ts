/** Independent equation and decimal-resolution audit; numerical, not experimental validation. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_PARAMS, analyze, geometry, profileLimits, type Params } from '../src/model';

const TAU = 2 * Math.PI;
/** Re-evaluate the published normal-offset geometry without calling model profile functions. */
function independent(p: Params, t: number) {
  const ct = Math.cos(t), st = Math.sin(t), cn = Math.cos(p.N*t), sn = Math.sin(p.N*t);
  const ax = p.R*ct-p.N*p.e*cn, ay = p.R*st-p.N*p.e*sn;
  const speed = Math.hypot(ax,ay), nx = ax/speed, ny = ay/speed;
  const offset = p.rollerRadius+p.profileClearance;
  const x = p.R*ct-p.e*cn-offset*nx, y = p.R*st-p.e*sn-offset*ny;
  const curvature = (p.R*p.R+p.N**3*p.e*p.e-p.R*p.N*p.e*(p.N+1)*Math.cos((p.N-1)*t))/speed**3;
  const factor = 1-offset*curvature;
  return { x,y, dx:-ay*factor, dy:ax*factor,
    pressure:Math.acos(Math.max(0,Math.min(1,Math.abs(x*ny-y*nx)/Math.hypot(x,y))))*180/Math.PI };
}
function golden(fn:(t:number)=>number,a:number,b:number) {
  const ratio = (Math.sqrt(5)-1)/2;
  let c = b-ratio*(b-a), d = a+ratio*(b-a), fc = fn(c), fd = fn(d);
  for(let i=0;i<70;i++) {
    if(fc<fd) {b=d;d=c;fd=fc;c=b-ratio*(b-a);fc=fn(c);}
    else {a=c;c=d;fc=fd;d=a+ratio*(b-a);fd=fn(d);}
  }
  return Math.min(fc,fd,fn(a),fn(b));
}
function periodicMinimum(fn:(t:number)=>number,period:number,count:number) {
  const h = period/count, values = Array.from({length:count},(_,i)=>fn(i*h));
  let result = Math.min(...values);
  for(let i=0;i<count;i++) if(values[i]<=values[(i+count-1)%count] && values[i]<=values[(i+1)%count])
    result = Math.min(result,golden(fn,(i-1)*h,(i+1)*h));
  return result;
}
function integrals(p:Params,panels:number) {
  const Z = p.N-1,h=TAU/Z/panels;
  let area=0,perimeter=0;
  for(let i=0;i<=panels;i++) {
    const g=independent(p,i*h),w=i===0||i===panels?1:i%2?4:2;
    area+=w*(g.x*g.dy-g.y*g.dx)/2;
    perimeter+=w*Math.hypot(g.dx,g.dy);
  }
  return {grossArea:area*h/3*Z,perimeter:perimeter*h/3*Z};
}
function inspect(name:string,p:Params) {
  const model=geometry(p), period=TAU/(p.N-1), high=integrals(p,16384);
  const pressure=periodicMinimum(t=>independent(p,t).pressure,period,512);
  let outerLigament=Infinity;
  for(const phase of [0,Math.PI/(p.N-1)]) for(let pin=0;pin<p.outputCount;pin++) {
    const angle=TAU*pin/p.outputCount+phase,cx=p.outputPitchRadius*Math.cos(angle),cy=p.outputPitchRadius*Math.sin(angle);
    const distance2=periodicMinimum(t=>{const q=independent(p,t);return(q.x-cx)**2+(q.y-cy)**2;},TAU,Math.max(4096,(p.N-1)*256));
    outerLigament=Math.min(outerLigament,Math.sqrt(distance2)-(p.outputPinRadius+p.e+p.outputClearance));
  }
  const nominalDiameter=2*(p.outputPinRadius+p.e),diameter=nominalDiameter+2*p.outputClearance;
  return {name,parameters:p,geometry:{outputHoleDiameterMm:diameter,nominalMinimumHoleDiameterMm:nominalDiameter,
    pressureMinimumDegrees:pressure,outerHoleLigamentMm:outerLigament,...high},
    model:{pressureMinimumDegrees:model.pressureMin,outerHoleLigamentMm:model.outerHoleLigament,grossArea:model.grossArea,perimeter:model.perimeter},
    absoluteErrors:{pressureMinimumDegrees:Math.abs(model.pressureMin-pressure),outerHoleLigamentMm:Math.abs(model.outerHoleLigament-outerLigament),
      grossAreaMm2:Math.abs(model.grossArea-high.grossArea),perimeterMm:Math.abs(model.perimeter-high.perimeter),outputHoleDiameterMm:Math.abs(2*model.outputHoleRadius-diameter)},
    limits:profileLimits(p)};
}
const reference={...DEFAULT_PARAMS,N:36,R:34,rollerRadius:2.5,e:.75,outputPinRadius:2.5,outputPitchRadius:22,boreRadius:10.5,discThickness:5,discGap:1};
const cases=[inspect('Default',DEFAULT_PARAMS),inspect('36-pin reference',reference),inspect('36-pin near cusp',{...reference,e:.79}),
  inspect('Li geometry',{...DEFAULT_PARAMS,N:40,R:82,rollerRadius:3.5,e:1.5})];
const checks=cases.map(c=>({name:c.name,passed:c.absoluteErrors.pressureMinimumDegrees<1e-8&&c.absoluteErrors.outerHoleLigamentMm<1e-6
  &&c.absoluteErrors.grossAreaMm2<1e-7&&c.absoluteErrors.perimeterMm<1e-7&&c.absoluteErrors.outputHoleDiameterMm<1e-12}));
const cycleConvergence=[reference,{...reference,e:.79}].map(p=>({eccentricityMm:p.e,levels:[120,360,720].map(samples=>{
  const a=analyze(p,samples);return {samplesPerInputTurn:samples,averagingSamples:a.averagingSamples,inputRevolutions:a.repeatInputRevolutions,
    meanEfficiency:a.meanEfficiency,meanLossW:a.meanLosses.total,peakForceN:a.peakForce,peakHertzMPa:a.peakHertzPressure,peakBearingLoadN:a.peakBearingLoad};
})}));
const report={protocol:'cycloid-precision-audit/v1',passed:checks.every(c=>c.passed),checks,cases,cycleConvergence,
  interpretation:['All calculations retain double precision; decimal display and CAD chord tolerance are distinct.',
    'Independent extrema are refined from every sampled local minimum; this is a numerical check, not a global formal proof.',
    'A 0.001 display increment does not establish 0.001 physical accuracy for stress, load, friction or efficiency estimates.',
    'The cycle analysis caps whole-repeat averaging at 8192 samples; identical 360/720 results can indicate this cap, not proven convergence.',
    'Output hole diameter must be at least output roller diameter + 2*eccentricity in this circular-hole construction. Extra radial clearance equals half the remaining diameter.']};
mkdirSync(resolve('output'),{recursive:true});
writeFileSync(resolve('output/precision-validation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(cases.map(c=>({name:c.name,...c.absoluteErrors})),null,2));
if(!report.passed)process.exitCode=1;
