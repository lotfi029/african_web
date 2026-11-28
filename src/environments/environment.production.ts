/**
 * Production environment — swapped in for `environment.ts` by
 * `angular.json`'s production build configuration (`fileReplacements`),
 * which is `ng build`'s default. See `environment.ts` for what each key is
 * for and why this pair replaced `src/site-config.ts`.
 *
 * DOMAIN CONFIRMED (2026-09-22): `darafrica.org`; MOVED (2026-10-02) to
 * `africadawah.org`. Originally per
 * ../../docs/38-hostinger-shared-deployment-review.md §7 — the same
 * registrable domain as `apiUrl` below, which the `ha_sid` session
 * cookie's `sameSite:'strict'` (host-only, no `domain` attribute) requires.
 * `angular.json`'s `allowedHosts` must agree with this value. It also lists
 * darkgrey-cobra-338468.hostingersite.com, Hostinger's temporary domain for
 * this site, which LiteSpeed's page optimizer fetches after each deploy.
 */
export const environment = {
  production: true,
  apiUrl: 'https://api.africadawah.org',
  siteOrigin: 'https://africadawah.org',
  storeOrigin: 'https://store.africadawah.org',
};
