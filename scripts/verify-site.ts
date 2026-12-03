/** Verify the actual published HTML without executing JavaScript. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { SITE_GUIDES } from '../src/siteContent';
import { HOME_TITLE, SITE_URL, siteBase } from '../src/site';

const dist = resolve('dist');
const base = siteBase(process.env.CYCLOID_BASE_PATH || '/');
const paths = ['', ...SITE_GUIDES.map(g => `${g.slug}/`)];
const pages = new Map<string, Document>();
for (const path of paths) {
  const html = readFileSync(resolve(dist, path, 'index.html'), 'utf8');
  const document = new JSDOM(html, { url: `https://build.invalid${base}${path}` }).window.document;
  pages.set(path, document);
  assert.equal(document.querySelectorAll('title').length, 1, `${path}: unique title`);
  assert.equal(document.querySelectorAll('meta[name="description"]').length, 1, `${path}: description`);
  assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), SITE_URL + path);
  assert.equal(document.querySelector('meta[property="og:url"]')?.getAttribute('content'), SITE_URL + path);
  assert.equal(document.querySelector('meta[property="og:image"]')?.getAttribute('content'), SITE_URL + 'social-preview.png');
  assert.ok(document.querySelector('h1')?.textContent?.length, `${path}: readable main heading`);
  assert.ok((document.body.textContent || '').trim().length > 1500, `${path}: readable content without JavaScript`);
  assert.ok(!document.querySelector('meta[name="robots"][content*="noindex"]'));
  assert.ok(document.querySelectorAll('a[href]').length >= 7, `${path}: crawlable links`);
  const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent!));
  assert.ok(schemas.length > 0);
  assert.equal(schemas[0].author.name, 'Agnay Bakshi');
  assert.ok(!schemas[0].aggregateRating && !schemas[0].review, 'Do not invent reviews');
  if (!path) {
    assert.equal(document.title, HOME_TITLE);
    assert.equal(schemas[0]['@type'], 'SoftwareApplication');
    assert.ok(document.querySelector('#guides') && !document.querySelector('#root #guides'), 'React must not replace static content');
    assert.ok(document.querySelector('noscript'));
    const token = process.env.GOOGLE_SITE_VERIFICATION;
    assert.equal(document.querySelector('meta[name="google-site-verification"]')?.getAttribute('content'), token || undefined);
  } else {
    assert.equal(schemas[0]['@type'], 'TechArticle');
    assert.equal(schemas[0].headline, document.querySelector('h1')!.textContent);
    assert.equal(document.querySelectorAll('script:not([type="application/ld+json"])').length, 0, 'Guides must work with no JS');
    assert.ok(document.querySelector('article pre'), `${path}: equation or concrete workflow example`);
  }
}
for (const [path, document] of pages) {
  const current = new URL(`https://build.invalid${base}${path}`);
  for (const node of document.querySelectorAll('[href], [src]')) {
    const reference = node.getAttribute('href') || node.getAttribute('src');
    if (!reference || /^(data:|mailto:)/.test(reference)) continue;
    const url = new URL(reference, current);
    if (url.origin !== current.origin) continue;
    assert.ok(url.pathname.startsWith(base), `${path}: link escapes deployment base: ${reference}`);
    const relative = decodeURIComponent(url.pathname.slice(base.length));
    const file = resolve(dist, relative + (url.pathname.endsWith('/') ? 'index.html' : ''));
    assert.ok(file.startsWith(dist + '/') || file.startsWith(dist + '\\'), 'Resolved path must remain in dist');
    assert.ok(existsSync(file) && statSync(file).isFile(), `${path}: missing local link or asset ${reference}`);
    if (url.hash) {
      const targetPath = relative.replace(/index\.html$/, '');
      const targetDocument = pages.get(targetPath);
      assert.ok(targetDocument?.getElementById(decodeURIComponent(url.hash.slice(1))), `${path}: missing fragment ${reference}`);
    }
  }
}
const sitemap = new JSDOM(readFileSync(resolve(dist, 'sitemap.xml'), 'utf8'), {contentType: 'application/xml'}).window.document;
assert.equal(sitemap.querySelector('parsererror'), null);
assert.deepEqual([...sitemap.querySelectorAll('loc')].map(n => n.textContent), paths.map(path => SITE_URL + path));
assert.ok(!existsSync(resolve(dist, 'robots.txt')), 'Project robots.txt is not the origin-root crawler policy');
const png = readFileSync(resolve(dist, 'social-preview.png'));
assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
assert.equal(png.readUInt32BE(16), 1200); assert.equal(png.readUInt32BE(20), 630);
console.log(`Static SEO check passed: ${pages.size} readable pages, canonical URLs, metadata, JSON-LD, sitemap, internal links, fragments and social image. Base: ${base}`);
