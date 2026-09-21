/**
 * The `development` counterpart of src/site-config.ts — angular.json swaps
 * the two with `fileReplacements` in build:development, so local dev gets
 * the loopback origin and `ng build` (production by default) never does.
 *
 * Must export exactly the same symbols, with exactly the same types, as
 * src/site-config.ts. There is no compiler check that enforces that across
 * a file replacement: if you add an export to site-config.ts, add it here
 * in the same commit or `ng serve` breaks and `ng build` does not.
 */
export const SITE_ORIGIN = 'http://localhost:4000';
