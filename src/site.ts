import { SITE_GUIDES, type SiteGuide } from './siteContent';

export const SITE_URL = 'https://agnaybakshi.github.io/cycloid-lab/';
export const REPOSITORY_URL = 'https://github.com/agnaybakshi/cycloid-lab';
export const CONTENT_UPDATED = '2026-12-08';
export const HOME_TITLE = 'Cycloidal Gearbox Simulator & CAD Generator | Cycloid Lab';
export const HOME_DESCRIPTION = 'Free, open-source two-phase cycloidal gearbox simulator. Explore geometry, pressure angle and estimated backlash; generate separate DXF parts and Fusion profiles.';
const AUTHOR = { '@type': 'Person', name: 'Agnay Bakshi', url: 'https://github.com/agnaybakshi' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export function siteBase(base = '/'): string {
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) throw new Error('The site base must be a slash-delimited local path, such as /cycloid-lab/.');
  return base;
}
const jsonScript = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const byline = () => `<p class="site-byline">Created and maintained by <a href="${AUTHOR.url}">Agnay Bakshi</a> · Updated <time datetime="${CONTENT_UPDATED}">8 December 2026</time></p>`;

export function siteHead(base: string, guide?: SiteGuide, verification = ''): string {
  siteBase(base);
  const canonical = SITE_URL + (guide ? `${guide.slug}/` : '');
  const title = guide ? guide.title : HOME_TITLE;
  const description = guide?.description ?? HOME_DESCRIPTION;
  const schema = guide ? {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: guide.heading,
    description, mainEntityOfPage: canonical, url: canonical, author: AUTHOR,
    datePublished: CONTENT_UPDATED, dateModified: CONTENT_UPDATED, inLanguage: 'en',
    image: SITE_URL + 'social-preview.png', isAccessibleForFree: true,
  } : {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Cycloid Lab',
    description, url: SITE_URL, applicationCategory: 'DesignApplication', operatingSystem: 'Web browser',
    isAccessibleForFree: true, author: AUTHOR, softwareVersion: '0.1.0',
    license: `${REPOSITORY_URL}/blob/main/LICENSE`, sameAs: REPOSITORY_URL,
    image: SITE_URL + 'social-preview.png', browserRequirements: 'JavaScript is required for the interactive simulator.',
  };
  return `<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="author" content="${AUTHOR.name}">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}seo.css">
<link rel="sitemap" type="application/xml" href="${base}sitemap.xml">
<meta property="og:type" content="${guide ? 'article' : 'website'}">
<meta property="og:site_name" content="Cycloid Lab">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE_URL}social-preview.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Cycloid Lab: calculated cycloidal disc and ring rollers, with two-phase geometry, pressure angle and CAD export.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${SITE_URL}social-preview.png">
${verification ? `<meta name="google-site-verification" content="${escapeHtml(verification)}">` : ''}
${jsonScript(schema)}
${guide ? jsonScript({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
  { '@type': 'ListItem', position: 1, name: 'Cycloid Lab', item: SITE_URL },
  { '@type': 'ListItem', position: 2, name: guide.heading, item: canonical },
] }) : ''}`;
}

function guideCards(base: string, exclude?: string): string {
  return `<div class="site-guide-grid">${SITE_GUIDES.filter(g => g.slug !== exclude).map(g => `<a class="site-guide-card" href="${base}${g.slug}/"><span>DESIGN GUIDE</span><h3>${escapeHtml(g.heading)}</h3><p>${escapeHtml(g.description)}</p><b>Read guide →</b></a>`).join('')}</div>`;
}
function siteFooter(base: string): string {
  return `<footer class="site-footer"><span>Cycloid Lab · MIT-licensed research prototype</span><nav aria-label="Project links"><a href="${base}">Simulator</a><a href="${base}validation/">Methods &amp; validation</a><a href="${REPOSITORY_URL}">Source code</a><a href="${base}sitemap.xml">Sitemap</a></nav></footer>`;
}

/** This content stays outside React's root: visitors and crawlers see the same text. */
export function homeContent(base: string): string {
  siteBase(base);
  return `<section class="site-content site-home" id="guides" aria-labelledby="site-title">
<div class="site-intro"><span class="site-eyebrow">FREE &amp; OPEN SOURCE</span>
<h1 id="site-title">Cycloidal gearbox simulator and generator</h1>
<p class="site-lead">Design and visualize a two-phase cycloidal reducer in your browser. Change the geometry, inspect pressure angle and estimated contact loads, compare clearance backlash, and generate profiles for CAD.</p>
<p>Cycloid Lab models a single-stage, fixed-ring gearbox with two cycloidal discs whose eccentric phases are 180° apart. A ring with N rollers drives discs with N − 1 lobes. Geometry inputs use millimetres; circle sizes are shown as diameters.</p>
<a class="site-button" href="#root">Use the simulator ↑</a>
<noscript><p class="site-notice">Enable JavaScript to use the interactive simulator. All the design guides below are readable without it.</p></noscript>
${byline()}</div>
<div class="site-feature-grid">
<section><h2>Explore the geometry</h2><p>Adjust roller count, pitch diameter, eccentricity, output-hole size and disc thickness. Compare profiles, check cusp and interference limits, and view the two discs in 2D or 3D.</p></section>
<section><h2>Understand the calculations</h2><p>Inspect pressure angle, a first-order clearance-backlash estimate, nominal contact forces, Hertz pressure and a stated efficiency-loss model. Read the assumptions before interpreting results as hardware performance.</p></section>
<section><h2>Generate CAD profiles</h2><p>Download separate DXFs for Disc A, Disc B, ring rollers and output pins, or generate a Fusion Python script using closed fitted splines. Save and restore design parameters with JSON.</p></section>
</div>
<section class="site-guide-section" aria-labelledby="guide-heading"><span class="site-eyebrow">EQUATIONS, EXAMPLES &amp; PRACTICAL STEPS</span><h2 id="guide-heading">Cycloidal drive design guides</h2>${guideCards(base)}</section>
<aside class="site-notice"><h2>What has been validated?</h2><p>The source includes numerical geometry, kinematics and export tests. Loads, efficiency and clearance backlash are bounded model estimates, not measured gearbox performance or a rated torque. Native import and extrusion of the revised Fusion fitted-spline script remain unverified. <a href="${base}validation/">Read the methods, sources and validation limits.</a></p></aside>
${siteFooter(base)}</section>`;
}

const figures: Record<string, {src: string; alt: string; caption: string; height: number}> = {
  'eccentricity-limits': {src: 'eccentricity.svg', height: 560, alt: 'Fixed-ring pitch diameter and the eccentricity between the input shaft axis and cycloidal disc axis.', caption: 'Eccentricity is the distance between axes. It is not a bearing radius or diameter.'},
  'fusion-export': {src: 'output-hole-clearance.svg', height: 580, alt: 'A 5 mm output roller, 0.75 mm eccentricity, and 6.5 mm ideal output hole before extra radial clearance.', caption: 'The output hole includes motion allowance as well as any additional clearance: Dh = Do + 2e + 2c.'},
};

export function guideHtml(guide: SiteGuide, base: string): string {
  siteBase(base);
  const figure = figures[guide.slug];
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#112228">${siteHead(base, guide)}</head>
<body class="guide-page"><a class="site-skip" href="#article">Skip to guide</a><header class="site-header"><a class="site-brand" href="${base}"><img src="${base}favicon.svg" width="40" height="40" alt=""><span>CYCLOID LAB<small>Cycloidal gearbox simulator and generator</small></span></a><a class="site-button" href="${base}#root">Open simulator</a></header>
<main class="site-content site-article" id="article"><nav class="site-breadcrumbs" aria-label="Breadcrumb"><a href="${base}#guides">Design guides</a><span aria-hidden="true">/</span><span>${escapeHtml(guide.title)}</span></nav>
<article><span class="site-eyebrow">CYCLOIDAL DRIVE DESIGN GUIDE</span><h1>${escapeHtml(guide.heading)}</h1><p class="site-lead">${escapeHtml(guide.lead)}</p>${byline()}
${figure ? `<figure class="site-figure"><img src="${base}diagrams/${figure.src}" width="840" height="${figure.height}" alt="${escapeHtml(figure.alt)}"><figcaption>${escapeHtml(figure.caption)}</figcaption></figure>` : ''}
<nav class="site-contents" aria-label="On this page"><b>On this page</b><ol>${guide.sections.map((s,i) => `<li><a href="#section-${i+1}">${escapeHtml(s.heading)}</a></li>`).join('')}</ol></nav>
${guide.sections.map((s,i) => `<section class="site-guide-section" id="section-${i+1}"><h2>${escapeHtml(s.heading)}</h2>${s.html}</section>`).join('')}</article>
<section class="site-guide-section"><h2>Continue exploring</h2>${guideCards(base, guide.slug)}</section>${siteFooter(base)}</main></body></html>`;
}

export function sitemapXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...SITE_GUIDES.map(g => g.slug + '/')].map(path => `  <url><loc>${SITE_URL}${path}</loc><lastmod>${CONTENT_UPDATED}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}
