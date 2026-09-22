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
 * which is what src/server.ts and scripts/check-contract.mjs read. This file
 * is plain Node ESM and cannot import the TypeScript environment, so the
 * hostname is repeated here on purpose; there are only two places.
 */
const API_TARGET = 'https://api.darafrica.org';

export default [
  {
    context: ['/api'],
    target: API_TARGET,
    changeOrigin: true,
    secure: true,
  },
  {
    // `/files/*` sits outside the `/api/v1` prefix on the backend (its main.ts
    // excludes it from setGlobalPrefix), so it needs its own entry rather than
    // riding the one above. Same origin: files.darafrica.org does not resolve.
    context: ['/files'],
    target: API_TARGET,
    changeOrigin: true,
    secure: true,
  },
];
