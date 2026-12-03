# Search visibility and publication

The public simulator is at https://agnaybakshi.github.io/cycloid-lab/.

## What the build publishes

- A persistent, visible introduction and guide index outside the React root. This HTML is delivered to visitors and crawlers without requiring JavaScript; it is not hidden or bot-specific content.
- Four separate HTML pages: `eccentricity-limits/`, `pressure-angle/`, `fusion-export/`, and `validation/`. Each has a descriptive title, description, canonical URL, author, real navigation links, equations/examples and source links.
- Application/article JSON-LD describing the visible content. There are no fabricated reviews or ratings; this metadata does not guarantee rich results.
- `sitemap.xml` with the five canonical URLs, a favicon, and a 1200 × 630 PNG social preview. The guide illustrations and social card can be regenerated with `python scripts/generate-seo-assets.py` (optional Pillow dependency).

The Vite plugin in `scripts/sitePlugin.ts` generates pages during `npm run build` and serves them in development. `scripts/verify-site.ts` checks the actual output without executing JavaScript: content, links/fragments, metadata, JSON-LD, sitemap and image dimensions. `CYCLOID_BASE_PATH=/cycloid-lab/` sets deployment paths; canonical URLs remain the public production address. Guide pages have no runtime JavaScript dependency.

Content and sitemap modification dates are deliberately maintained in `src/site.ts`. Update the date when the published explanatory content changes; do not advance it merely because CI ran. Keep numerical examples consistent with the model and preserve the distinction between numerical checks and experimental validation.

## Google Search Console: account setup still required

No Search Console account or property was configured as part of this release. The site owner can complete the following:

1. Open [Search Console](https://search.google.com/search-console/) and add a **URL-prefix** property for `https://agnaybakshi.github.io/cycloid-lab/`. Do not try to verify ownership of the entire `github.io` domain.
2. Choose **HTML tag** verification. Copy the value of the tag's `content` attribute into a GitHub Actions repository variable named `GOOGLE_SITE_VERIFICATION`. This is a public verification value, not a Google account password or API key. Alternatively, supply the tag to the maintainer for this repository.
3. Run the Pages workflow again. Its build injects the verification meta tag into the homepage's original HTML. Return to Search Console and select **Verify**. Keep the tag installed for continued verification.
4. Submit `https://agnaybakshi.github.io/cycloid-lab/sitemap.xml` under Sitemaps. Inspect the homepage and guide URLs, then request indexing where appropriate.
5. Use Search Console's indexing and performance reports to measure discovery, impressions and clicks. Published files and successful HTTP responses do not prove that a search engine has indexed or ranked them.

Reference: [Google's ownership verification instructions](https://support.google.com/webmasters/answer/9008080).

## Crawler access and AI search

At the time of this change, the public site had no `noindex` directive or observed robots block. An effective robots file for this hostname belongs at `https://agnaybakshi.github.io/robots.txt`; a file at `/cycloid-lab/robots.txt` would not control origin-root crawling. This release does not create that misleading project-level file or change the separate personal-site repository. Missing robots.txt alone is not a crawling prohibition.

Keep search crawlers permitted if a root policy is later introduced. OpenAI's OAI-SearchBot controls ChatGPT search crawling separately from GPTBot training choices. No llms.txt or special AI ranking claims are included. Source: [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots), [Google's generative AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

## Traffic measurement

This release adds no visitor tracking. Analytics setup and consent handling, if wanted, are a separate task. GitHub repository traffic is not a count of simulator visitors. Search Console measures search visibility after account verification; it is not a complete usage analytics system.
