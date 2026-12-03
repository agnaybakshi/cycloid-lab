import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Chart } from './Chart';

test('pin chart renders distinct grouped bars, integer labels and accessible inspection instructions', () => {
  const html = renderToStaticMarkup(createElement(Chart, {
    x: [1, 2, 3, 4, 5, 6], kind: 'bar', integerXTicks: true,
    series: [{ name: 'Disc A', color: '#118c83', values: [0, 3, 4, 0, 0, 0] }, { name: 'Disc B', color: '#e28859', values: [0, 0, 0, 0, 3, 4] }],
    xLabel: 'Output pin number', yLabel: 'Normal load (N)',
  }));
  assert.equal((html.match(/<rect /g) ?? []).length, 13, '12 pin bars plus one clip rectangle');
  assert.ok(!html.includes('<path'), 'Discrete pin data must not imply a continuous line');
  assert.ok(html.includes('tabindex="0"'));
  assert.ok(html.includes('left and right arrow keys'));
  assert.ok(!/NaN|Infinity/.test(html));
});

test('physical pressure-angle axis ends at 90 and undefined samples are not represented as zero', () => {
  const html = renderToStaticMarkup(createElement(Chart, {
    x: [0, 1, 2, 3], series: [{ name: 'Pressure angle', color: '#118c83', values: [90, 34, null, 90] }],
    xLabel: 'Profile parameter (degrees)', yLabel: 'Pressure angle (degrees)', yDomain: [0, 90], yTicks: [0, 30, 60, 90],
  }));
  assert.ok(html.includes('>90</text>'));
  assert.ok(!html.includes('97.2'));
  const path = html.match(/<path d="([^"]*)"/)?.[1] ?? '';
  assert.equal((path.match(/M/g) ?? []).length, 2, 'Missing sample separates the plotted segments');
  assert.equal((path.match(/L/g) ?? []).length, 1);
});

test('fixed-domain clipping is disclosed rather than hiding out-of-range data silently', () => {
  const html = renderToStaticMarkup(createElement(Chart, {
    x: [0, 1], series: [{ name: 'Efficiency', color: '#118c83', values: [NaN, 105] }],
    xLabel: 'Load', yLabel: 'Efficiency', percent: true,
  }));
  assert.ok(html.includes('outside the displayed axis range'));
  assert.ok(html.includes('>100%</text>'));
  assert.ok(!/NaN|Infinity/.test(html));
});
test('defined all-zero data is distinguished from missing data and x-domain clipping is disclosed', () => {
  const zero = renderToStaticMarkup(createElement(Chart, {
    x: [1, 2], series: [{ name: 'Load', color: '#118c83', values: [0, 0] }], xLabel: 'Pin', yLabel: 'Force', kind: 'bar',
  }));
  assert.ok(zero.includes('All defined samples are zero.'));
  const clipped = renderToStaticMarkup(createElement(Chart, {
    x: [1, 2, 3], xDomain: [1, 2], series: [{ name: 'Load', color: '#118c83', values: [1, 2, 3] }], xLabel: 'Pin', yLabel: 'Force',
  }));
  assert.ok(clipped.includes('outside the displayed axis range'));
});
