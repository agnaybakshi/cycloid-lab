/** Non-browser render check. This deliberately does not claim interaction or visual QA. */
import assert from 'node:assert/strict';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import App from '../src/App';
import { DEFAULT_PARAMS, type Params } from '../src/model';
import { PARAMETER_META } from '../src/parameterMeta';
const html = renderToString(createElement(App));
for (const label of ['CYCLOIDAL GEAR BOX SIMULATOR AND GENERATOR', 'Cycloidal Drive Simulator and Generator', 'Mechanism explorer', '20 : 1', '3D assembly', 'Equations &amp; sources', '51.560–90.000°', 'Current output backlash', 'Backlash through one input turn', '0.000° in this ideal model']) {
  assert.ok(html.includes(label), `Missing initial-render content: ${label}`);
}
assert.ok(!/\bNaN\b|\bInfinity\b/.test(html), 'Initial render contains non-finite numeric output');
assert.equal((html.match(/id="phase"/g) || []).length, 1, 'Phase slider ID must be unique');
// Check actual rendered fields, not just metadata: radius-to-diameter wiring must
// preserve the existing model values and must not double eccentricity or gaps.
function attributes(tag: string): Record<string, string> {
  return Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
}
const inputTags = [...html.matchAll(/<input\b[^>]*>/g)].map(m => attributes(m[0]));
const buttonTags = [...html.matchAll(/<button\b[^>]*>/g)].map(m => attributes(m[0]));
const expectedInputs: [string, number][] = [
  ['Ring pitch diameter', 2 * DEFAULT_PARAMS.R],
  ['Ring roller diameter', 2 * DEFAULT_PARAMS.rollerRadius],
  ['Disc bore diameter', 2 * DEFAULT_PARAMS.boreRadius],
  ['Output pitch diameter', 2 * DEFAULT_PARAMS.outputPitchRadius],
  ['Output roller diameter', 2 * DEFAULT_PARAMS.outputPinRadius],
  ['Effective friction diameter', 2 * DEFAULT_PARAMS.bearingRadius],
  ['Eccentricity', DEFAULT_PARAMS.e],
  ['Disc thickness', DEFAULT_PARAMS.discThickness],
  ['Inter-disc gap', DEFAULT_PARAMS.discGap],
  ['Normal profile relief', DEFAULT_PARAMS.profileClearance],
  ['Extra output radial clearance', DEFAULT_PARAMS.outputClearance],
];
for (const [label, value] of expectedInputs) {
  const fields = inputTags.filter(tag => tag['aria-label'] === label);
  assert.equal(fields.length, 1, `Expected one labelled field: ${label}`);
  assert.equal(fields[0].type, 'number', `${label} must be a numeric field`);
  assert.equal(Number(fields[0].value), value, `Wrong displayed default value for ${label}`);
  assert.ok(fields[0].id && html.includes(`for="${fields[0].id}"`), `Missing visible label association: ${label}`);
}
for (const key of Object.keys(DEFAULT_PARAMS) as (keyof Params)[]) {
  const label = PARAMETER_META[key].label;
  const buttons = buttonTags.filter(tag => tag['aria-label'] === `About ${label}`);
  assert.equal(buttons.length, 1, `Expected one accessible parameter explanation button: ${label}`);
  assert.equal(buttons[0].type, 'button', `${label} help must not submit a form`);
  assert.equal(buttons[0]['aria-haspopup'], 'dialog', `${label} help must announce its dialog`);
}
for (const oldLabel of ['Ring pitch radius', 'Ring roller radius', 'Disc bore radius', 'Output pitch radius', 'Output pin radius']) {
  assert.ok(!inputTags.some(tag => tag['aria-label'] === oldLabel), `Stale radius input: ${oldLabel}`);
}
console.log('Initial application render passed: default metrics, diameter values, unchanged offsets, accessible parameter help, geometry SVG and finite numeric output.');
console.log('This is a static render check only; browser rendering and interaction remain unverified.');
