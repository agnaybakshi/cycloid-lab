import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS, validate } from './model';
import { parseLibrary, serializeLibrary, makeSavedDesign, writeLibrary, LIBRARY_KEY } from './designLibrary';
import { withOutputHoleDiameter, outputHoleDiameter, minimumOutputHoleDiameter } from './outputSizing';
import { formatNumber } from './precision';

const now = '2026-11-27T08:00:00.000Z';
test('named and shortlisted saved designs retain unrounded parameters across backup restore',()=>{
  const p={...DEFAULT_PARAMS,e:1.234567890123,outputClearance:.012345678901};
  const row={...makeSavedDesign(p,'  Prototype A  ','ABS, 5 mm bearings','design-a',now),shortlisted:true};
  const data=parseLibrary(serializeLibrary([row]));
  assert.deepEqual(data,[{...row,name:'Prototype A'}]);
  assert.notEqual(data[0].parameters,p);
  assert.equal(data[0].parameters.e,p.e);
  assert.throws(()=>parseLibrary(serializeLibrary([row,row])),/duplicate/);
  assert.throws(()=>parseLibrary(serializeLibrary([{...row,parameters:{...p,extra:123}} as typeof row])),/unknown/);
  assert.throws(()=>parseLibrary('{oops'));
});
test('library write uses a separate key and exposes storage failures',()=>{
  const row=makeSavedDesign(DEFAULT_PARAMS,'Baseline','','a',now);
  let key='',value='';writeLibrary({setItem:(k,v)=>{key=k;value=v;}},[row]);
  assert.equal(key,LIBRARY_KEY);assert.deepEqual(parseLibrary(value),[row]);
  assert.throws(()=>writeLibrary({setItem:()=>{throw new Error('Quota exceeded');}},[row]),/Quota/);
});
test('editable output hole diameter preserves its full precision and rejects interference through geometry validation',()=>{
  const p={...DEFAULT_PARAMS,outputPinRadius:2.5,e:1.3};
  const q=withOutputHoleDiameter(p,7.723456789);
  assert.ok(Math.abs(outputHoleDiameter(q)-7.723456789)<1e-12);
  assert.equal(q.outputPinRadius,p.outputPinRadius);
  assert.equal(minimumOutputHoleDiameter(p),7.6);
  const tooSmall=withOutputHoleDiameter(p,7.5);
  assert.ok(tooSmall.outputClearance<0);
  assert.ok(validate(tooSmall).some(v=>v.severity==='error'));
  assert.equal(withOutputHoleDiameter(p,7.6).outputClearance,0);
});
test('display preserves three decimals while small values remain nonzero and counts remain integral',()=>{
  assert.equal(formatNumber(1.234567), '1.235');
  assert.equal(formatNumber(21,1),'21.000');
  assert.equal(formatNumber(36,0),'36');
  assert.equal(formatNumber(.000000123456789),'1.23457e-7');
  assert.equal(formatNumber(null),'—');
  assert.equal(formatNumber(-0),'0.000');
});
