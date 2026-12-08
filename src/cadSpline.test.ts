import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, profilePoint } from './model';
import { createCadSpline, evaluateCadSpline, MAX_CAD_SPANS } from './cadSpline';

test('smooth periodic CAD curve stays inside its continuous deviation bound across whole profiles', () => {
  for (const p of [DEFAULT_PARAMS,
    {...DEFAULT_PARAMS,N:36,R:34,e:.75,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:36,R:34,e:.79,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:46,R:45,e:.82,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13},
    {...DEFAULT_PARAMS,N:46,R:46,e:.93,rollerRadius:1.75,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13},
    {...DEFAULT_PARAMS,N:46,R:46,e:.928,rollerRadius:1.75,outputCount:8,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13},
    // Regression fixtures that exhausted the old uniform-knot export budget.
    {...DEFAULT_PARAMS,N:120,R:65,e:.4529717893516999,rollerRadius:1.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:100,R:65,e:.576563073472017,rollerRadius:1.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:12,R:36,e:1.5,rollerRadius:4,profileClearance:.03,outputPitchRadius:19,outputPinRadius:3,boreRadius:8}]) {
    const s = createCadSpline(p);
    assert.ok(s.maxErrorBound < .001 && s.maxObservedError < s.maxErrorBound);
    assert.ok(s.spanCount <= MAX_CAD_SPANS);
    assert.equal(s.knots.length, s.controlPoints.length+4);
    let largest = 0;
    for (let span=0; span<s.spanCount; span++) {
      // Offsets intentionally differ from the fitter's seed checks.
      for (const u of [.071,.293,.617,.923]) {
        const a = evaluateCadSpline(s,span,u), b = profilePoint(p,s.parameters[span]+u*(s.parameters[span+1]-s.parameters[span]));
        largest = Math.max(largest,Math.hypot(a.x-b.x,a.y-b.y));
      }
    }
    assert.ok(largest <= s.maxErrorBound, `${p.N} pins: ${largest} > ${s.maxErrorBound}`);
    const first=evaluateCadSpline(s,0,0), last=evaluateCadSpline(s,s.spanCount-1,1);
    assert.ok(Math.hypot(first.x-last.x,first.y-last.y)<1e-11);
    assert.equal(s.parameters.length,s.spanCount+1);
    assert.equal(s.parameters[0],0);assert.equal(s.parameters.at(-1),2*Math.PI);
    // Simple knots preserve C2 throughout; repeated poles/intervals close the seam.
    assert.deepEqual(s.controlPoints.slice(-3),s.controlPoints.slice(0,3));
    assert.ok(s.knots.every((k,i)=>i===0||k>s.knots[i-1]));
    for(let i=0;i<7;i++)assert.ok(Math.abs(s.knots[s.spanCount+i]-s.knots[i]-2*Math.PI)<2e-14);
    const d=s.controlPoints.slice(0,-1).map((a,i)=>({x:3*(s.controlPoints[i+1].x-a.x)/(s.knots[i+4]-s.knots[i+1]),y:3*(s.controlPoints[i+1].y-a.y)/(s.knots[i+4]-s.knots[i+1])}));
    const second=(i:number)=>({x:2*(d[i+1].x-d[i].x)/(s.knots[i+4]-s.knots[i+2]),y:2*(d[i+1].y-d[i].y)/(s.knots[i+4]-s.knots[i+2])});
    const left=second(0),right=second(s.spanCount);
    assert.ok(Math.hypot(left.x-right.x,left.y-right.y)<1e-8*Math.max(1,Math.hypot(left.x,left.y)));
  }
});

test('a profile that still exceeds the complexity budget fails without relaxing requested accuracy', () => {
  const p={...DEFAULT_PARAMS,N:240,R:240,rollerRadius:1,e:.9,
    outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5};
  assert.throws(()=>createCadSpline(p,.00001),/Cannot certify a 0\.00001 mm.*software complexity limit/);
});

test('adaptive knots reduce the hanging 46-pin designs below 3000 poles without loosening 0.001 mm',()=>{
  for(const e of [.928,.93]) {
    const p={...DEFAULT_PARAMS,N:46,R:46,rollerRadius:1.75,e,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13};
    const s=createCadSpline(p,.001);
    assert.ok(s.controlPoints.length<3000,`${e}: ${s.controlPoints.length} poles`);
    assert.ok(s.maxErrorBound<=.00095);
    const widths=s.parameters.slice(0,-1).map((t,i)=>s.parameters[i+1]-t);
    assert.ok(Math.max(...widths)>2*Math.min(...widths),'Refinement must concentrate samples in the sharp regions.');
  }
});

test('tighter smooth export tolerance preserves the curve while increasing resolution', () => {
  const coarse=createCadSpline(DEFAULT_PARAMS,.01), fine=createCadSpline(DEFAULT_PARAMS,.0001);
  assert.ok(fine.spanCount > coarse.spanCount);
  assert.ok(fine.maxErrorBound <= .0001);
  assert.throws(()=>createCadSpline(DEFAULT_PARAMS,NaN),/tolerance/);
});
