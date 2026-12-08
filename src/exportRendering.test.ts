import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExportPanel } from './App';
import { AssemblyPreview } from './AssemblyPreview';
import { DEFAULT_PARAMS, analyze } from './model';
import { assemblyDrawing } from './export';

test('export UI offers only separate DXF parts and reports one smooth CAD outline and its geometric tolerance', () => {
  const p = { ...DEFAULT_PARAMS, N: 36, R: 34, e: .75, rollerRadius: 2.5, outputPinRadius: 2.5, outputPitchRadius: 22, boreRadius: 10.5, discThickness: 5, discGap: 1 };
  const html = renderToStaticMarkup(createElement(ExportPanel, { p, a: analyze(p, 120) }));
  assert.ok(html.indexOf('Download separate DXFs (ZIP)') < html.indexOf('Individual parts and data'));
  for (const label of ['Disc A DXF','Disc B DXF','Ring rollers DXF','Output pins DXF']) assert.ok(html.includes(label),label);
  assert.ok(!html.includes('Download assembly DXF'));
  assert.ok(!html.includes('Download parts DXF'));
  assert.match(html, /separate sketch for each file/);
  assert.match(html, /one fixed, smooth spline per disc/);
  assert.match(html, /1 closed spline/);
  assert.match(html, /0.0025 mm permits 2.5 microns/);
  assert.match(html, /internal curve sections; one CAD curve/);
  assert.doesNotMatch(html, /DXF POLYLINE|DXF polylines retain segmented edges/);
  assert.match(html, /input angle fixed at 0°/);
  assert.match(html, /value="0.001"/);
  assert.match(html, /starting at z = <b>6.000 mm<\/b>/);
  assert.equal((html.match(/<path[^>]+data-layer="DISC_A"/g) || []).length, 1);
  assert.equal((html.match(/<path[^>]+data-layer="DISC_B"/g) || []).length, 1);
  assert.equal((html.match(/<circle[^>]+data-layer="RING_ROLLERS"/g) || []).length, 36);
  assert.equal((html.match(/<circle[^>]+data-layer="OUTPUT_PINS"/g) || []).length, 6);
  for (const layer of ['DISC_A','DISC_B']) assert.equal((html.match(new RegExp(`<circle[^>]+data-layer="${layer}"`,'g')) || []).length, 7);
  assert.ok(!/\bNaN\b|\bInfinity\b/.test(html));
});

test('parts preview retains every entity from the exported scene and states the layout meaning', () => {
  const drawing = assemblyDrawing(DEFAULT_PARAMS, { layout: 'parts', tolerance: .01 });
  const html = renderToStaticMarkup(createElement(AssemblyPreview, { drawing }));
  assert.equal((html.match(/data-layer=/g) || []).length, drawing.entities.length);
  assert.match(html, /Separated component groups for individual extrusion/);
  assert.match(html, /transform="scale\(1 -1\)"/);
});
