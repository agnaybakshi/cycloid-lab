/** Isolated DOM integration tests, not a claim of live browser or Fusion QA. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { DEFAULT_PARAMS, analyze, type Params } from './model';
import { LIBRARY_KEY, parseLibrary } from './designLibrary';
import { outputHoleDiameter } from './outputSizing';
import { createDesignJson } from './export';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage,
  HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
const { createElement, act, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { DesignLibraryPanel } = await import('./DesignLibraryPanel');
const { default: App, ParameterPanel, ExportPanel } = await import('./App');
const { HelpParamsProvider } = await import('./InfoButton');

const input = (label:string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
const button = (text:string) => [...document.querySelectorAll('button')].find(b=>b.textContent?.trim()===text)!;
async function click(node:HTMLElement) { assert.ok(node); await act(async()=>node.click()); }
async function fill(node:HTMLInputElement|HTMLTextAreaElement, text:string) {
  assert.ok(node);
  await act(async()=>{
    Object.getOwnPropertyDescriptor(node.tagName==='TEXTAREA'?dom.window.HTMLTextAreaElement.prototype:dom.window.HTMLInputElement.prototype,'value')!.set!.call(node,text);
    node.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
  });
}
async function mount(element:ReturnType<typeof createElement>) {
  const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
  await act(async()=>root.render(element));
  return async()=>{await act(async()=>root.unmount());host.remove();};
}

test('preset menu keeps the selected preset and tracks manual edits and restored parameters',async()=>{
  let latest=DEFAULT_PARAMS;
  let replace: (p:Params)=>void = ()=>{};
  function Harness(){const [p,setP]=useState(DEFAULT_PARAMS);latest=p;replace=setP;return createElement(ParameterPanel,{p,setP});}
  const unmount=await mount(createElement(Harness));
  const select=()=>document.querySelector('#preset') as HTMLSelectElement;
  try {
    assert.equal(select().value,'compact');
    for(const [key,count] of [['low',12],['paper',40],['compact',21]] as const){
      await act(async()=>{select().value=key;select().dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
      assert.equal(select().value,key);
      assert.equal(latest.N,count);
      assert.equal(Number(input('Ring pitch diameter').value),2*latest.R);
    }
    await fill(input('Input speed'),'610');
    await act(async()=>input('Input speed').dispatchEvent(new dom.window.FocusEvent('focusout',{bubbles:true})));
    assert.equal(latest.rpm,610);
    assert.equal(select().value,'custom');
    await act(async()=>replace({...DEFAULT_PARAMS}));
    assert.equal(select().value,'compact');
    await act(async()=>replace({...DEFAULT_PARAMS,e:1.23456789}));
    assert.equal(select().value,'custom');
  } finally { await unmount(); }
});

test('header opens a local design JSON, preserves precision and keeps current design after a rejected upload',async()=>{
  localStorage.clear();
  const unmount=await mount(createElement(App));
  const upload=async(file:File)=>{
    const picker=input('Design JSON file');
    Object.defineProperty(picker,'files',{configurable:true,value:[file]});
    await act(async()=>{picker.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await new Promise(resolve=>setTimeout(resolve,0));});
    assert.equal(picker.value,'');
  };
  try {
    assert.ok(document.querySelector('.brand-symbol svg.cycloid-logo'));
    assert.match(document.querySelector('.brand')!.textContent!,/CYCLOIDAL GEAR BOX SIMULATOR AND GENERATOR/);
    await click(button('Equations & sources'));
    assert.ok(!document.body.textContent!.includes('Geometric inspiration:'));
    assert.ok(!document.body.textContent!.includes('Interface inspiration:'));
    const p={...DEFAULT_PARAMS,e:1.234567890123,outputClearance:.012345678901};
    await upload(new File(['\uFEFF'+createDesignJson(p)],'My reducer.json',{type:'application/json'}));
    assert.deepEqual(JSON.parse(localStorage.getItem('cycloid-lab-v1')!),p);
    assert.equal(document.querySelector('[aria-current="page"]')!.textContent,'Overview');
    assert.match(document.querySelector('.toast')!.textContent!,/My reducer.json loaded/);
    assert.equal((document.querySelector('#preset') as HTMLSelectElement).value,'custom');
    await upload(new File(['{"bad":true}'],'Bad design.json',{type:'application/json'}));
    assert.match(document.querySelector('.toast')!.textContent!,/Import failed/);
    assert.deepEqual(JSON.parse(localStorage.getItem('cycloid-lab-v1')!),p);
    await upload(new File([createDesignJson(DEFAULT_PARAMS)],'Baseline.json',{type:'application/json'}));
    assert.equal((document.querySelector('#preset') as HTMLSelectElement).value,'compact');
  } finally { await unmount(); }
});

test('library saves, shortlists, loads, updates and restores a removed candidate without losing a later save',async()=>{
  localStorage.clear();let current:Params|null=null;
  let unmount=await mount(createElement(DesignLibraryPanel,{p:DEFAULT_PARAMS,onLoad:p=>{current=p;}}));
  await fill(input('Design name'),'Prototype A');await fill(input('Design notes'),'ABS; compare bearing fit');
  await click(button('Save as new design'));
  assert.equal(parseLibrary(localStorage.getItem(LIBRARY_KEY)!)[0].name,'Prototype A');
  await click(input('Add Prototype A to shortlist'));
  assert.equal(parseLibrary(localStorage.getItem(LIBRARY_KEY)!)[0].shortlisted,true);
  await click(button('Load'));assert.deepEqual(current,DEFAULT_PARAMS);
  await fill(input('Design notes'),'Bench test planned');await click(button('Update selected design'));
  assert.equal(parseLibrary(localStorage.getItem(LIBRARY_KEY)!)[0].notes,'Bench test planned');
  await click(input('Remove saved design Prototype A'));
  await fill(input('Design name'),'Prototype B');await click(button('Save as new design'));
  await click(button('Undo last removal'));
  assert.deepEqual(new Set(parseLibrary(localStorage.getItem(LIBRARY_KEY)!).map(d=>d.name)),new Set(['Prototype A','Prototype B']));
  await unmount();
  unmount=await mount(createElement(DesignLibraryPanel,{p:DEFAULT_PARAMS,onLoad:()=>{}}));
  assert.equal(document.querySelectorAll('.saved-design').length,2);
  assert.ok(document.body.textContent!.includes('Bench test planned'));
  await unmount();
});

test('hole input commits three-plus-decimal dimensions independently of roller diameter and updates help diagram',async()=>{
  let latest=DEFAULT_PARAMS;
  function Harness(){const [p,setP]=useState(DEFAULT_PARAMS);latest=p;return createElement(HelpParamsProvider,{params:p,children:createElement(ParameterPanel,{p,setP})});}
  const unmount=await mount(createElement(Harness));
  await fill(input('Output hole diameter'),'10.724567');
  await act(async()=>input('Output hole diameter').dispatchEvent(new dom.window.FocusEvent('focusout',{bubbles:true})));
  assert.ok(Math.abs(outputHoleDiameter(latest)-10.724567)<1e-12);
  assert.equal(latest.outputPinRadius,DEFAULT_PARAMS.outputPinRadius);
  assert.ok(Math.abs(latest.outputClearance-.0622835)<1e-12);
  // jsdom does not emulate the native dialog top layer; mock only its lifecycle.
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new dom.window.Event('close'));};
  await click(input('About Output hole diameter'));
  assert.ok(document.querySelector('dialog[open] svg'));
  assert.match(document.querySelector('dialog')!.textContent!,/10\.725/);
  await click(input('Close explanation'));assert.equal(document.querySelector('dialog'),null);
  await unmount();
});

test('separate-parts download creates a ZIP and individual DXFs through connected download anchors',async()=>{
  const contents:Blob[]=[];const filenames:string[]=[];const cleanup:Array<()=>void>=[];
  const create=URL.createObjectURL,revoke=URL.revokeObjectURL,timer=globalThis.setTimeout;
  const anchorClick=dom.window.HTMLAnchorElement.prototype.click;
  URL.createObjectURL=blob=>{contents.push(blob as Blob);return 'blob:test-export';};
  URL.revokeObjectURL=()=>{};
  dom.window.HTMLAnchorElement.prototype.click=function(){assert.ok(this.isConnected);filenames.push(this.download);};
  globalThis.setTimeout=((fn:()=>void,ms?:number,...args:unknown[])=>ms===60000?(cleanup.push(fn),0):timer(fn,ms,...args)) as typeof setTimeout;
  let unmount:undefined|(()=>Promise<void>);
  try {
    unmount=await mount(createElement(ExportPanel,{p:DEFAULT_PARAMS,a:analyze(DEFAULT_PARAMS,120)}));
    assert.equal(input('Profile export tolerance').value,'0.001');
    await click(button('Download separate DXFs (ZIP)'));
    assert.deepEqual(filenames,['cycloid-smooth-parts.zip']);
    const zip=new Uint8Array(await contents[0].arrayBuffer());
    assert.deepEqual([...zip.slice(0,4)],[0x50,0x4b,0x03,0x04]);
    const archiveText=new TextDecoder().decode(zip);
    for (const label of ['DISC_A','DISC_B','RING_ROLLERS','OUTPUT_PINS']) assert.ok(archiveText.includes(label));
    await click(button('Disc A DXF'));
    const text=await contents[1].text();
    assert.ok(text.includes('AC1015')&&text.includes('DISC_A')&&text.includes('EOF'));
    // The reusable DXF document template can contain unused layer definitions;
    // only actual drawing entities determine which part this file imports.
    const entities=text.split('ENTITIES')[1].split('ENDSEC')[0];
    assert.ok(entities.includes('DISC_A'));
    assert.ok(!entities.includes('DISC_B')&&!entities.includes('RING_ROLLERS')&&!entities.includes('OUTPUT_PINS'));
    assert.equal(cleanup.length,2);
    await click(button('Download Fusion script'));
    assert.equal(filenames[2],'CycloidLabSmoothImport.py');
    assert.match(await contents[2].text(),/adsk\.fusion/);
    assert.match(await contents[2].text(),/^# CycloidLabSmoothImport - fixed-nurbs-/);
    assert.match(document.querySelector('.fusion-native-export')!.textContent!,/website does not replace a script already installed/);
  } finally {
    if(unmount)await unmount();cleanup.forEach(fn=>fn());URL.createObjectURL=create;URL.revokeObjectURL=revoke;
    globalThis.setTimeout=timer;dom.window.HTMLAnchorElement.prototype.click=anchorClick;
  }
});

test('export accuracy is explicit and an invalid tolerance disables CAD downloads until corrected',async()=>{
  const p={...DEFAULT_PARAMS,N:100,R:65,e:.576563073472017,rollerRadius:1.5,
    outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5};
  const unmount=await mount(createElement(ExportPanel,{p,a:analyze(p,24)}));
  const setTolerance=async(value:string)=>{
    await fill(input('Profile export tolerance'),value);
    await act(async()=>input('Profile export tolerance').dispatchEvent(new dom.window.FocusEvent('focusout',{bubbles:true})));
  };
  try {
    assert.equal(button('Download separate DXFs (ZIP)').disabled,false);
    await setTolerance('0.000001');
    assert.equal(button('Download separate DXFs (ZIP)').disabled,true);
    assert.equal(button('Download Fusion script').disabled,true);
    assert.match(document.querySelector('[role="alert"]')!.textContent!,/tolerance must be between 0\.00001/);
    assert.equal(input('Profile export tolerance').value,'0.000001'); // Never auto-loosen accuracy.
    await setTolerance('0.0025');
    assert.equal(button('Download separate DXFs (ZIP)').disabled,false);
    assert.equal(button('Download Fusion script').disabled,false);
    assert.match(document.querySelector('.export-precision-note')!.textContent!,/2\.500 microns/);
  } finally { await unmount(); }
});
