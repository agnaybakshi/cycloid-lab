import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BacklashPanel } from './App';
import { analyze, DEFAULT_PARAMS, evaluate } from './model';
import { formatNumber } from './precision';

test('backlash display distinguishes ideal zero from hardware backlash and exposes the measurement convention', () => {
  const p = DEFAULT_PARAMS, a = analyze(p), s = a.cycle[0];
  const html = renderToStaticMarkup(createElement(BacklashPanel, { p, a, s }));
  assert.match(html, /input held fixed/);
  assert.match(html, /Full reversal width/);
  assert.match(html, /0\.000° in this ideal model/);
  assert.match(html, /does not mean a printed gearbox has zero backlash/);
  assert.match(html, /Full output backlash \(°\)/);
  assert.match(html, /About Current output backlash/);
  assert.ok(!/NaN|Infinity/.test(html));
});

test('nonzero backlash display follows the selected phase and preserves unknown results as gaps', () => {
  const p = { ...DEFAULT_PARAMS, outputCount: 5, profileClearance: .003, outputClearance: .007 };
  const a = analyze(p), s = evaluate(p, 1.371);
  const html = renderToStaticMarkup(createElement(BacklashPanel, { p, a, s }));
  assert.ok(html.includes(formatNumber(s.backlash.outputDegrees)));
  assert.ok(!html.includes('Zero entered clearance gives'));
  assert.match(html, /separate scenarios, not numbers to add/);
  const unknown = { ...s, backlash: { ...s.backlash, outputDegrees: null } };
  const absent = { ...a, cycle: a.cycle.map(v => ({ ...v, backlash: { ...v.backlash, outputDegrees: null } })) };
  const missingHtml = renderToStaticMarkup(createElement(BacklashPanel, { p, a: absent, s: unknown }));
  assert.ok(missingHtml.includes('—'));
  assert.ok(!/NaN|Infinity/.test(missingHtml));
});

test('large-clearance approximation flags are visibly disclosed beside the backlash graph', () => {
  const p = { ...DEFAULT_PARAMS, outputClearance: .1 }, a = analyze(p);
  assert.equal(a.backlash.approximationWarning, true);
  const html = renderToStaticMarkup(createElement(BacklashPanel, { p, a, s: a.cycle[0] }));
  assert.match(html, /weakens this first-order estimate/);
  assert.match(html, /Bearing internal play/);
});
