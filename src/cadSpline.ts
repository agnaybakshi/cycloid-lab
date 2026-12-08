import { profilePoint, validate, type Params, type Point } from './model';

const TAU = 2 * Math.PI;
export const MAX_CAD_SPANS = 16384;
const MAX_CERTIFICATION_INTERVALS = 250000;
const MAX_SPAN_CERTIFICATION_INTERVALS = 4096;
export interface CadSpline {
  degree: 3;
  periodic: true;
  controlPoints: Point[];
  knots: number[];
  /** Actual analytic-profile t at each span boundary, from 0 through 2*pi. */
  parameters: number[];
  spanCount: number;
  tolerance: number;
  maxErrorBound: number;
  maxObservedError: number;
}

function cosineRange(a: number, b: number) {
  let low = Math.min(Math.cos(a), Math.cos(b)), high = Math.max(Math.cos(a), Math.cos(b));
  if (Math.ceil(a / TAU) <= Math.floor(b / TAU)) high = 1;
  if (Math.ceil((a - Math.PI) / TAU) <= Math.floor((b - Math.PI) / TAU)) low = -1;
  return { low, high };
}

/** Conservative |q''(t)| bound, including the roller normal offset. */
export function secondDerivativeBound(p: Params, start: number, end: number) {
  const n = p.N, range = cosineRange((n - 1) * start, (n - 1) * end);
  const speed = Math.sqrt(Math.max(0, p.R ** 2 + (n * p.e) ** 2 - 2 * p.R * n * p.e * range.high));
  const accel2 = p.R ** 2 + (n ** 2 * p.e) ** 2 - 2 * p.R * n ** 2 * p.e * range.low;
  const jerk = Math.sqrt(p.R ** 2 + (n ** 3 * p.e) ** 2 - 2 * p.R * n ** 3 * p.e * range.low);
  if (!(speed > 0)) throw new Error('The profile has a zero-speed generating curve.');
  return (Math.sqrt(Math.max(0, accel2)) + (p.rollerRadius + p.profileClearance)
    * (jerk / speed + 2 * accel2 / speed ** 2)) * (1 + 1e-12);
}

/** de Boor on one nonzero span; local poles/knots have degree+1 / 2*degree+2 entries. */
function deBoor(points: Point[], knots: number[], degree: number, t: number): Point {
  const d = points.map(point => ({...point}));
  for (let r=1; r<=degree; r++) for (let j=degree; j>=r; j--) {
    const alpha=(t-knots[j])/(knots[j+degree+1-r]-knots[j]);
    d[j]={x:(1-alpha)*d[j-1].x+alpha*d[j].x,y:(1-alpha)*d[j-1].y+alpha*d[j].y};
  }
  return d[degree];
}

/** Solve the nonuniform periodic cubic interpolation system in O(n). */
function periodicPoles(points: Point[], knots: number[]): Point[] {
  const n=points.length, lower:number[]=[], diagonal:number[]=[], upper:number[]=[];
  for (let i=0;i<n;i++) {
    const k=knots.slice(i,i+8), weights=[];
    for (let axis=0;axis<3;axis++) weights.push(deBoor(Array.from({length:4},(_,j)=>({x:j===axis?1:0,y:0})),k,3,k[3]).x);
    [lower[i],diagonal[i],upper[i]]=weights;
  }
  // Sherman-Morrison reduction of the two cyclic corner entries.
  const alpha=lower[0], beta=upper[n-1], gamma=-diagonal[0];
  const solve=(rhs:number[])=>{
    const d=diagonal.slice(), x=rhs.slice(); d[0]-=gamma;d[n-1]-=alpha*beta/gamma;
    for(let i=1;i<n;i++){const f=lower[i]/d[i-1];d[i]-=f*upper[i-1];x[i]-=f*x[i-1];}
    x[n-1]/=d[n-1];
    for(let i=n-2;i>=0;i--)x[i]=(x[i]-upper[i]*x[i+1])/d[i];
    return x;
  };
  const u=Array<number>(n).fill(0);u[0]=gamma;u[n-1]=beta;
  const z=solve(u), denominator=1+z[0]+alpha*z[n-1]/gamma;
  const axes=(['x','y'] as const).map(axis=>{
    const x=solve(points.map(point=>point[axis])), factor=(x[0]+alpha*x[n-1]/gamma)/denominator;
    return x.map((value,i)=>value-factor*z[i]);
  });
  return points.map((_,i)=>({x:axes[0][i],y:axes[1][i]}));
}

/** One nonuniform cubic B-spline span, with local coordinate u in [0,1]. */
export function evaluateCadSpline(spline: Pick<CadSpline,'controlPoints'|'knots'>,span:number,u:number): Point {
  const k=spline.knots.slice(span,span+8),t=k[3]+u*(k[4]-k[3]);
  return deBoor(spline.controlPoints.slice(span,span+4),k,3,t);
}

/** Exact cubic Bezier representation of a span, for bounds only (not CAD segmentation). */
function spanBezier(spline: Pick<CadSpline,'controlPoints'|'knots'>,span:number): Point[] {
  const c=spline.controlPoints.slice(span,span+4), k=spline.knots.slice(span,span+8),h=k[4]-k[3];
  const derivatives=Array.from({length:3},(_,i)=>({x:3*(c[i+1].x-c[i].x)/(k[i+4]-k[i+1]),y:3*(c[i+1].y-c[i].y)/(k[i+4]-k[i+1])}));
  const a=deBoor(c,k,3,k[3]),b=deBoor(c,k,3,k[4]);
  const da=deBoor(derivatives,k.slice(1,-1),2,k[3]),db=deBoor(derivatives,k.slice(1,-1),2,k[4]);
  return [a,{x:a.x+h*da.x/3,y:a.y+h*da.y/3},{x:b.x-h*db.x/3,y:b.y-h*db.y/3},b];
}
function bezierPoint(c:Point[],u:number):Point {
  const v=1-u,w=[v*v*v,3*v*v*u,3*v*u*u,u*u*u];
  return {x:c.reduce((a,p,i)=>a+w[i]*p.x,0),y:c.reduce((a,p,i)=>a+w[i]*p.y,0)};
}
function bezierSecond(c:Point[],u:number):number {
  return 6*Math.hypot((1-u)*(c[0].x-2*c[1].x+c[2].x)+u*(c[1].x-2*c[2].x+c[3].x),
    (1-u)*(c[0].y-2*c[1].y+c[2].y)+u*(c[1].y-2*c[2].y+c[3].y));
}

/** Bounded tessellation for topology checks only; never written as CAD edges. */
export function flattenCadSpline(spline:CadSpline) {
  const points:Point[]=[],budget=spline.tolerance/16;let maxErrorBound=0;
  for(let i=0;i<spline.spanCount;i++) {
    const c=spanBezier(spline,i),second=Math.max(bezierSecond(c,0),bezierSecond(c,1));
    const divisions=Math.max(2,Math.ceil(Math.sqrt(second/(8*budget))));
    if(points.length+divisions>250000)throw new Error('Smooth profile topology check exceeds 250,000 samples. Increase export tolerance.');
    maxErrorBound=Math.max(maxErrorBound,second/(8*divisions**2)+1e-9);
    for(let j=0;j<divisions;j++)points.push(bezierPoint(c,j/divisions));
  }
  return {points,maxErrorBound};
}

/**
 * ONE C2 periodic cubic curve, shared verbatim by DXF and Fusion. Adaptive
 * nonuniform knots concentrate poles where the analytic profile needs them.
 * Acceptance still requires the continuous bound on EVERY checked interval:
 * |S-q| <= max(endpoint errors) + (sup|S''|+sup|q''|) h^2/8.
 * S'' is linear in each span. Bernstein convex-hull bounds on differences of
 * each rotated span certify tooth symmetry, including unequal-knot arithmetic.
 */
export function createCadSpline(p:Params,tolerance=.001):CadSpline {
  const errors=validate(p).filter(issue=>issue.severity==='error');
  if(errors.length)throw new Error(errors.map(issue=>issue.message).join(' '));
  if(!Number.isFinite(tolerance)||tolerance<.00001||tolerance>.25)throw new Error('Export tolerance must be between 0.00001 and 0.25 mm.');
  const lobes=p.N-1,period=TAU/lobes,maxPerTooth=Math.floor(MAX_CAD_SPANS/lobes),budget=.95*tolerance;
  let local=Array.from({length:17},(_,i)=>period*i/16);
  let certificationIntervals=0;
  for(let iteration=0;iteration<40;iteration++) {
    const perTooth=local.length-1,n=perTooth*lobes;
    const parameters=Array.from({length:n},(_,i)=>local[i%perTooth]+Math.floor(i/perTooth)*period);parameters.push(TAU);
    // Extend the last/first three knot intervals across the periodic seam.
    const knots=[...parameters.slice(n-3,n).map(t=>t-TAU),...parameters,...parameters.slice(1,4).map(t=>t+TAU)];
    const poles=periodicPoles(parameters.slice(0,-1).map(t=>profilePoint(p,t)),knots);
    const spline:CadSpline={degree:3,periodic:true,controlPoints:[poles[n-1],...poles,poles[0],poles[1]],
      knots,parameters,spanCount:n,tolerance,maxErrorBound:0,maxObservedError:0};
    const first=Array.from({length:perTooth},(_,i)=>spanBezier(spline,i));
    let symmetryError=0;
    for(let tooth=1;tooth<lobes;tooth++) {
      const angle=tooth*period,co=Math.cos(angle),si=Math.sin(angle);
      for(let i=0;i<perTooth;i++) {
        const c=spanBezier(spline,tooth*perTooth+i);
        for(let j=0;j<4;j++)symmetryError=Math.max(symmetryError,Math.hypot(first[i][j].x*co-first[i][j].y*si-c[j].x,
          first[i][j].x*si+first[i][j].y*co-c[j].y));
      }
    }
    const reserve=symmetryError+1e-9,refine:Array<{span:number;error:number}>=[];
    for(let i=0;i<perTooth;i++) {
      const c=first[i],start=local[i],width=local[i+1]-start;
      let observed=0;
      const error=(u:number)=>{
        const s=bezierPoint(c,u),q=profilePoint(p,start+u*width),e=Math.hypot(s.x-q.x,s.y-q.y);
        observed=Math.max(observed,e);spline.maxObservedError=Math.max(spline.maxObservedError,e);return e;
      };
      for(let j=0;j<=8;j++)error(j/8);
      if(observed+reserve>=budget){refine.push({span:i,error:observed});continue;}
      const second=(u:number)=>bezierSecond(c,u)/width**2;
      const pending=[{a:0,b:1,ea:error(0),eb:error(1),depth:0}];
      let spanIntervals=0;
      while(pending.length) {
        if(++certificationIntervals>MAX_CERTIFICATION_INTERVALS)
          throw new Error(`Cannot certify the requested ${tolerance} mm profile within the bounded verification budget. No less-accurate curve was exported. Try a larger tolerance or a less sharply curved design.`);
        // A nearly exhausted error margin can require excessive subdivision.
        // Refine the actual spline instead; never accept an uncertified interval.
        if(++spanIntervals>MAX_SPAN_CERTIFICATION_INTERVALS){refine.push({span:i,error:observed});break;}
        const {a,b,ea,eb,depth}=pending.pop()!;
        const bound=Math.max(ea,eb)+reserve+(secondDerivativeBound(p,start+a*width,start+b*width)
          +Math.max(second(a),second(b)))*((b-a)*width)**2/8;
        if(bound<=budget){spline.maxErrorBound=Math.max(spline.maxErrorBound,bound);continue;}
        const mid=(a+b)/2,em=error(mid);
        if(em+reserve>=budget||depth>=22){refine.push({span:i,error:observed});break;}
        pending.push({a,b:mid,ea,eb:em,depth:depth+1},{a:mid,b,ea:em,eb,depth:depth+1});
      }
    }
    if(!refine.length)return spline;
    const available=maxPerTooth-perTooth;if(available<=0)break;
    // Use every remaining whole-tooth slot if a refinement would cross the cap.
    const selected=refine.sort((a,b)=>b.error-a.error).slice(0,available);
    const mids=selected.map(({span})=>(local[span]+local[span+1])/2);
    if(mids.some((mid,i)=>mid===local[selected[i].span]||mid===local[selected[i].span+1]))break;
    local=[...local,...mids].sort((a,b)=>a-b);
  }
  throw new Error(`Cannot certify a ${tolerance} mm smooth profile within the ${MAX_CAD_SPANS.toLocaleString('en-US')}-span export limit. This is a software complexity limit, not a gear-validity verdict. Try a larger export tolerance; this changes approximation accuracy, not running clearance. More lobes, a larger profile or sharper curvature need more spans. A span is a section of one spline, not a separate CAD face.`);
}
