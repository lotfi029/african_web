/**
 * Dev-server only — `angular.json`'s `serve.options.proxyConfig` reads this,
 * and it has no effect on a production build. `.mjs` rather than `.json` so
 * this comment can live next to the thing it explains, as in the sibling
 * ta3lom-web project.
 *
 * `ApiService` calls the relative `/api/v1/...` on both the server and the
 * client, deliberately, so Angular's HTTP transfer cache keys match and the
 * browser doesn't re-fetch every payload on hydration (see
 * src/app/core/api.service.ts). Something has to give that relative path an
 * origin, and which "something" depends on how the app is running:
 *
 *   * `ng serve`  -> this file.
 *   * `node dist/african-web/server/server.mjs` -> the http-proxy-middleware
 *     mounts in src/server.ts.
 *
 * Under `ng serve` that covers BOTH halves: the browser's requests, and the
 * SSR pass's own requests, which resolve against the dev server's host and
 * come back in here (src/server.ts only rewrites the Host to loopback in a
 * production build — see IS_STANDALONE_SERVER there).
 *
 * `target` must stay in step with `apiUrl` in src/environments/environment.ts,
 * which is what src/server.ts and scripts/check-contract.mjs read — *unless*
 * `API_TARGET` is set, in which case only `ng serve`'s two proxy entries
 * below move; `environment.ts`'s `apiUrl` (and therefore src/server.ts's own
 * `/api`/`/files` proxy and its SSR-side `fetch()` calls, e.g.
 * `resolveFromApi` for redirects) still points at production regardless.
 * That's deliberate scope, not an oversight: `environment.ts` is a build-time
 * constant shared with check-contract.mjs, and repos/40-ui-ux-pass-2-prompt.md
 * S0.3 only asks for the dev-server proxy to be redirectable. Practically:
 * under `ng serve` with `API_TARGET` set, the browser's `/api` calls go to
 * the local API, but the one SSR-side fetch above (redirect-map lookups)
 * still quietly hits production — read-only, so safe, but worth knowing if a
 * page looks like it's talking to the local API when only half of it is.
 *
 * Defaults to the current production URL so `npm start` behaves exactly as
 * today when `API_TARGET` is unset. This file is plain Node ESM and cannot
 * import the TypeScript environment, so the hostname is repeated here on
 * purpose; there are only two places.
 */
const API_TARGET = process.env.API_TARGET || 'https://api.africadawah.org';
// Only production's hostname needs a real TLS handshake; a local API target
// (http://localhost:3900) has no certificate to validate in the first place,
// and http-proxy-middleware's `secure` option is meaningless for a plain-http
// target anyway — kept explicit so it's obvious this isn't accidentally
// disabling TLS verification for the real backend.
const API_TARGET_SECURE = API_TARGET.startsWith('https:');

export default [
  {
    context: ['/api'],
    target: API_TARGET,
    changeOrigin: true,
    secure: API_TARGET_SECURE,
  },
  {
    // `/files/*` sits outside the `/api/v1` prefix on the backend (its main.ts
    // excludes it from setGlobalPrefix), so it needs its own entry rather than
    // riding the one above. Same origin: files.africadawah.org does not resolve.
    context: ['/files'],
    target: API_TARGET,
    changeOrigin: true,
    secure: API_TARGET_SECURE,
  },
  {
    // AFRICA-FIX H5: the API's `GET /health` (commit + last migration) for the
    // admin footer; src/server.ts mounts the same route in production.
    context: ['/health'],
    target: API_TARGET,
    changeOrigin: true,
    secure: API_TARGET_SECURE,
  },
];
