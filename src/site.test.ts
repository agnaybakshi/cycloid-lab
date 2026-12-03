import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { SITE_GUIDES } from './siteContent';
import { guideHtml, homeContent, siteHead, siteBase, SITE_URL } from './site';

test('static guide navigation works at root and repository bases with stable production canonicals', () => {
  for (const base of ['/', '/cycloid-lab/']) {
    for (const guide of SITE_GUIDES) {
      const document = new JSDOM(guideHtml(guide, base)).window.document;
      assert.equal(document.querySelector('link[rel="canonical"]')!.getAttribute('href'), SITE_URL + guide.slug + '/');
      assert.equal(document.querySelector('.site-brand')!.getAttribute('href'), base);
      assert.equal(document.querySelector('link[rel="stylesheet"]')!.getAttribute('href'), base + 'seo.css');
      assert.equal(document.querySelectorAll('h1').length, 1);
      assert.equal(document.querySelectorAll('.site-contents a').length, guide.sections.length);
    }
    const home = new JSDOM(homeContent(base)).window.document;
    assert.equal(home.querySelectorAll('.site-guide-card').length, SITE_GUIDES.length);
    for (const link of home.querySelectorAll('.site-guide-card')) assert.ok(link.getAttribute('href')!.startsWith(base));
  }
  assert.throws(() => siteBase('https://other.example/'));
  assert.throws(() => siteBase('/../../'));
});

test('verification markup is optional and escaped without introducing executable tags', () => {
  const plain = new JSDOM(`<head>${siteHead('/')}</head>`).window.document;
  assert.equal(plain.querySelector('meta[name="google-site-verification"]'), null);
  const token = '\"><script>alert(1)</script>';
  const document = new JSDOM(`<head>${siteHead('/', undefined, token)}</head>`).window.document;
  assert.equal(document.querySelector('meta[name="google-site-verification"]')!.getAttribute('content'), token);
  assert.equal(document.querySelectorAll('script:not([type="application/ld+json"])').length, 0);
  assert.equal(JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!).name, 'Cycloid Lab');
});
