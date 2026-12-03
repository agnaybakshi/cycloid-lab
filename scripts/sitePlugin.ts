import type { Plugin } from 'vite';
import { SITE_GUIDES } from '../src/siteContent';
import { guideHtml, homeContent, siteBase, siteHead, sitemapXml } from '../src/site';

/** Emit ordinary HTML pages: GitHub Pages does not need a server or SPA rewrites. */
export function sitePlugin(): Plugin {
  let base = '/';
  return {
    name: 'cycloid-static-guides',
    configResolved(config) { base = siteBase(config.base); },
    transformIndexHtml(html) {
      const source = html.replace(/<title>[\s\S]*?<\/title>/i, '')
        .replace(/<meta\s+name="description"[^>]*>/i, '');
      return source.replace('</head>', `${siteHead(base, undefined, process.env.GOOGLE_SITE_VERIFICATION || '')}</head>`)
        .replace('</body>', `${homeContent(base)}</body>`);
    },
    generateBundle() {
      for (const guide of SITE_GUIDES) this.emitFile({type: 'asset', fileName: `${guide.slug}/index.html`, source: guideHtml(guide, base)});
      this.emitFile({type: 'asset', fileName: 'sitemap.xml', source: sitemapXml()});
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url || '/', 'http://localhost').pathname;
        const localPath = path.startsWith(base) ? path.slice(base.length) : path.replace(/^\//, '');
        const guide = SITE_GUIDES.find(g => localPath === `${g.slug}/` || localPath === `${g.slug}/index.html`);
        if (!guide && localPath !== 'sitemap.xml') return next();
        response.setHeader('Content-Type', guide ? 'text/html; charset=utf-8' : 'application/xml; charset=utf-8');
        response.end(guide ? guideHtml(guide, base) : sitemapXml());
      });
    },
  };
}
