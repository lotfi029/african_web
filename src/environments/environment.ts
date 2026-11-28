/**
 * Development environment — what `ng serve` (`npm start`), `npm run watch`
 * and `ng test` all resolve to. `angular.json`'s **production** build
 * configuration swaps this file for `environment.production.ts` via
 * `fileReplacements`, so this one never reaches a production bundle.
 *
 * This replaced the old `src/site-config.ts` / `src/site-config.dev.ts`
 * pair, which worked the other way round — the production values were the
 * default and the *development* configuration replaced them. That meant
 * every local edit to the default file was a production SEO change, which
 * is exactly how those two files ended up as an uncommitted dirty diff
 * once already. The Angular convention (dev is the default, production is
 * the replacement) fails safe instead: forget the replacement and you ship
 * an obviously-wrong localhost origin rather than a silently-wrong
 * canonical.
 *
 * Must export exactly the same shape as `environment.production.ts`. There
 * is no compiler check across a file replacement: add a key here without
 * adding it there and `ng serve` works while `ng build` breaks.
 */
export const environment = {
  production: false,

  /**
   * Origin of the backend. Read by `src/server.ts` for the `/api` and
   * `/files` proxies it mounts, and by `scripts/check-contract.mjs`'s own
   * default.
   *
   * The app itself never uses this: `ApiService` calls the *relative*
   * `/api/v1/...` on both the server and the client, deliberately, so
   * Angular's HTTP transfer cache keys match and the browser doesn't
   * re-fetch every payload on hydration. `proxy.conf.mjs` (dev server) and
   * the Express proxy (production) are what give that relative path
   * somewhere to go — see `src/app/core/api.service.ts`.
   */
  apiUrl: 'https://api.africadawah.org',

  /**
   * The canonical public origin, used by `core/seo.service.ts` for
   * canonical/hreflang tags and by `src/server.ts` for sitemap.xml and
   * robots.txt. Isomorphic — this value ships in the browser bundle too,
   * which is why it is a build-time constant and not `process.env`.
   *
   * The dev server's own port, so a locally rendered canonical points at
   * the page you are actually looking at.
   */
  siteOrigin: 'http://localhost:4200',

  /**
   * The donation store (a separate site, lotfi029/african_store_web). Every
   * donate button on this site leaves for it — see `core/store-link.ts`.
   * There is no local copy of the store to point a dev build at, so this is
   * the live store in every environment.
   */
  storeOrigin: 'https://store.africadawah.org',
};
