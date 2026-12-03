import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, geometry, evaluate, validate } from './model';

const close = (a: number, b: number, tolerance = 1e-10) => assert.ok(Math.abs(a-b)<=tolerance,`${a} versus ${b}`);

test('pressure minimum is refined enough to preserve three decimal rounding independently of the profile grid', () => {
  // Fixtures independently evaluated from the normal-offset equation, scanning
  // and optimizing every local minimum; see scripts/validate-precision.ts.
  const reference={...DEFAULT_PARAMS,N:36,R:34,rollerRadius:2.5,e:.75,
    outputPinRadius:2.5,outputPitchRadius:22,boreRadius:10.5,discThickness:5};
  for(const [p,expected] of [
    [DEFAULT_PARAMS,51.56037163805847],
    [reference,34.67395698534058],
    [{...reference,e:.79},30.253335050794316],
    [{...DEFAULT_PARAMS,N:40,R:82,rollerRadius:3.5,e:1.5},41.84247318182135],
  ] as const) {
    const result=geometry(p).pressureMin;
    close(result,expected,1e-8);
    assert.equal(result.toFixed(3),expected.toFixed(3));
  }
});

test('output holes retain submillimetre input precision and changing clearance updates mass but not nominal loads', () => {
  const p={...DEFAULT_PARAMS,outputPinRadius:2.501,e:1.301,outputClearance:.012345};
  const g=geometry(p),larger={...p,outputClearance:p.outputClearance+.001};
  const big=geometry(larger);
  close(2*g.outputHoleRadius,7.628690,1e-12);
  close(2*big.outputHoleRadius-2*g.outputHoleRadius,.002,1e-12);
  close(g.area-big.area,p.outputCount*Math.PI*(big.outputHoleRadius**2-g.outputHoleRadius**2),1e-10);
  close(g.massPerDisc-big.massPerDisc,(g.area-big.area)*p.discThickness*p.density*1e-9,1e-14);
  close(evaluate(p,.31).maxForce,evaluate(larger,.31).maxForce,1e-12);
  assert.ok(validate(larger).some(issue=>issue.code==='nominal-contact'));
});
