import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HelpDiagram, dimensionValue } from './HelpDiagram';
import { DEFAULT_PARAMS } from './model';
import { PARAMETER_META, type HelpDiagramKind } from './parameterMeta';
import { RESULT_HELP } from './helpContent';

const p = { ...DEFAULT_PARAMS, N:36, R:34, rollerRadius:2.5, outputPinRadius:2.5,
  outputPitchRadius:22, e:.75, outputClearance:.1, boreRadius:10.5, discThickness:5, discGap:1 };

test('dimension diagrams distinguish bearing OD, eccentric movement and extra one-sided hole clearance', () => {
  const html = renderToStaticMarkup(createElement(HelpDiagram,{kind:'outputHole',params:p}));
  assert.match(html,/Hole: 6\.700 mm/);
  assert.match(html,/Roller: 5\.000 mm/);
  assert.match(html,/Centre offset e: 0\.750 mm/);
  assert.match(html,/Extra gap: 0\.100 mm/);
  assert.match(html,/current design/);
  assert.match(RESULT_HELP['Output hole diameter'].caution!,/roller Ø \+ 2e/);
  // A 0.100 mm radial clearance increases the diameter by 0.200 mm.
  const zeroGap = renderToStaticMarkup(createElement(HelpDiagram,{kind:'outputHole',params:{...p,outputClearance:0}}));
  assert.match(zeroGap,/Hole: 6\.500 mm/);
});

test('pitch and axial diagrams use current dimensions without doubling offsets or thickness', () => {
  const render = (kind:HelpDiagramKind) => renderToStaticMarkup(createElement(HelpDiagram,{kind,params:p}));
  assert.match(render('ringPitch'),/68\.000 mm/);
  assert.match(render('outputPitch'),/44\.000 mm/);
  assert.match(render('bore'),/21\.000 mm/);
  assert.match(render('eccentricity'),/0\.750 mm/);
  const stack=render('stack');
  assert.match(stack,/Thickness t: 5\.000 mm/);
  assert.match(stack,/Gap: 1\.000 mm/);
  assert.match(stack,/Stack: 11\.000 mm/);
  assert.equal(dimensionValue(.00001),'0.00001000');
  assert.equal(dimensionValue(1.23456),'1.235');
});

test('every diagram is labelled, finite and explicitly schematic, including symbolic fallback', () => {
  const kinds: HelpDiagramKind[] = ['ringPitch','ringRoller','eccentricity','stack','bore','profileRelief','outputPitch','outputHole','pressureAngle','curvature','ligament','backlash'];
  for (const kind of kinds) {
    for (const params of [p,undefined]) {
      const html=renderToStaticMarkup(createElement(HelpDiagram,{kind,params}));
      assert.match(html,/role="img" aria-labelledby=/,kind);
      assert.match(html,/<title id=/,kind);
      assert.match(html,/Illustration not to scale/,kind);
      assert.ok(!/NaN|Infinity/.test(html),kind);
    }
  }
  for (const meta of Object.values(PARAMETER_META)) {
    if (meta.unit==='mm') assert.equal(meta.step,.001,meta.label);
  }
});
