import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, profilePoint } from './model';
import { createCadSpline, evaluateCadSpline, MAX_CAD_SPANS } from './cadSpline';

test('smooth periodic CAD curve stays inside its continuous deviation bound across whole profiles', () => {
  for (const p of [DEFAULT_PARAMS,
    {...DEFAULT_PARAMS,N:36,R:34,e:.75,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:36,R:34,e:.79,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5},
    {...DEFAULT_PARAMS,N:46,R:45,e:.82,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13},
    // Regressions: the old quarter-tolerance prefilter rejected the 120-pin
    // profile, and geometric refinement skipped the final feasible 100-pin fit.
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
        const a = evaluateCadSpline(s,span,u), b = profilePoint(p,2*Math.PI*(span+u)/s.spanCount);
        largest = Math.max(largest,Math.hypot(a.x-b.x,a.y-b.y));
      }
    }
    assert.ok(largest <= s.maxErrorBound, `${p.N} pins: ${largest} > ${s.maxErrorBound}`);
    const first=evaluateCadSpline(s,0,0), last=evaluateCadSpline(s,s.spanCount-1,1);
    assert.ok(Math.hypot(first.x-last.x,first.y-last.y)<1e-11);
    // Simple uniform knots and repeated end poles make position/tangent/curvature periodic.
    assert.deepEqual(s.controlPoints.slice(-3),s.controlPoints.slice(0,3));
    assert.ok(s.knots.every((k,i)=>i===0||k-s.knots[i-1]===1));
  }
});

test('a profile that still exceeds the complexity budget fails without relaxing requested accuracy', () => {
  const p={...DEFAULT_PARAMS,N:46,R:45,rollerRadius:1,e:.9526110695418601,
    outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5};
  assert.throws(()=>createCadSpline(p,.001),/Cannot certify a 0\.001 mm.*software complexity limit/);
});

test('tighter smooth export tolerance preserves the curve while increasing resolution', () => {
  const coarse=createCadSpline(DEFAULT_PARAMS,.01), fine=createCadSpline(DEFAULT_PARAMS,.0001);
  assert.ok(fine.spanCount > coarse.spanCount);
  assert.ok(fine.maxErrorBound <= .0001);
  assert.throws(()=>createCadSpline(DEFAULT_PARAMS,NaN),/tolerance/);
});
