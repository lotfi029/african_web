/**
 * Legacy redirects (FR-G-08, plan correction 6). There is no public API for
 * the `redirects` table (only authenticated `/admin/redirects`), so this list
 * is hardcoded here as a stopgap — the real fix is a public read endpoint or
 * an Nginx `map` generated from that table; log it as a backend follow-up.
 *
 * The 5 Arabic `?p=` ids, the plans path, and the two governance-category
 * paths are unambiguous (docs/02-page-map.md). The 6 English-mirror `?p=`
 * ids (FR-G-08) are NOT individually mapped anywhere in the docs — two
 * source documents (10-functional-requirements.md and 01-site-scan.md) even
 * list them in different orders — so the pairing below to the English
 * governance pages is a best-effort guess, not a confirmed mapping. Redirect
 * to something plausible rather than 404, but this needs confirming against
 * the real legacy site before go-live.
 *
 * Split out of server.ts (plan W3, doc 31 §10.5): server.ts has side effects
 * on import (app.listen(), a live warmRedirectCache() fetch), so it can't be
 * imported from a unit test. This file has none — it's pure data — which is
 * what makes the prototype-key-safety spec possible at all.
 */
// A `Map`, not a plain object literal: `LEGACY_REDIRECTS['constructor']` on
// an object literal resolves to `Object.prototype.constructor` — truthy —
// and would be handed straight to `res.redirect()`. A `Map` has no
// prototype-key hazard at all, structurally rather than by convention.
export const LEGACY_REDIRECTS = new Map<string, string>([
  ['/?p=7497', '/ar/governance/assembly-members'],
  ['/?p=7539', '/ar/governance/board-members'],
  ['/?p=7598', '/ar/governance/assembly-meetings'],
  ['/?p=7526', '/ar/governance/board-meetings'],
  ['/?p=7513', '/ar/governance/reports'],
  ['/الخطط-التشغيلية', '/ar/governance/plans'],
  ['/governance-category/اللوائح-والسياسات/', '/ar/governance/policies'],
  ['/governance-category/حوكمة/', '/ar/governance/governance'],
  ['/en/the-language/', '/en/gate'],
  // English mirrors — best-effort pairing, unconfirmed (see comment above).
  // Served as 302s, not 301s (plan correction, M7): a wrong 301 is cached
  // indefinitely by browsers and search engines and is effectively
  // unshippable to correct once it's out; a 302 can still be fixed.
  ['/?p=7829', '/en/governance/assembly-members'],
  ['/?p=7834', '/en/governance/board-members'],
  ['/?p=7812', '/en/governance/assembly-meetings'],
  ['/?p=7818', '/en/governance/board-meetings'],
  ['/?p=7824', '/en/governance/reports'],
  ['/?p=7839', '/en/governance/plans'],
]);
export const UNCONFIRMED_LEGACY_KEYS = new Set(['/?p=7829', '/?p=7834', '/?p=7812', '/?p=7818', '/?p=7824', '/?p=7839']);
