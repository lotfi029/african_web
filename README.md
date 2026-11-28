# african-web

The Angular 22 front end for Home African / darafrica, server-side rendered with `@angular/ssr` behind an Express host (`src/server.ts`).

## Project docs

The numbered planning/decision/checklist docs referenced throughout this codebase (`docs/20-…`,
`docs/35-…`, etc. — search comments for `docs/`) live one level up from this repo, at `../../docs/`,
shared with the `africa_api` repo. There is no `docs/` directory inside `african_web` itself.

## Configuration

All build-time configuration lives in `src/environments/`, the standard
Angular pair:

| File | Used by | `fileReplacements` |
| --- | --- | --- |
| `environment.ts` | `ng serve`, `npm run watch`, `ng test` | the default |
| `environment.production.ts` | `ng build` (production is its default configuration) | swapped in |

Four keys, and both files must declare all four — a file replacement is
not type-checked across the swap:

- **`production`** — `src/server.ts` reads this as `IS_STANDALONE_SERVER`,
  to tell the real Node server apart from this same module loaded into the
  dev server.
- **`apiUrl`** — `https://api.africadawah.org`. The backend that
  `src/server.ts` proxies `/api` and `/files` to.
- **`siteOrigin`** — the canonical public origin, for `core/seo.service.ts`
  (canonical + hreflang tags) and for `sitemap.xml` / `robots.txt`.
- **`storeOrigin`** — `https://store.africadawah.org`, the donation store.
  Every donate button leaves for it (`core/store-link.ts`), and
  `/:lang/store` redirects there (`src/server.ts`).

This replaced `src/site-config.ts` + `src/site-config.dev.ts`, which worked
the other way round: production was the default and *development* was the
replacement, so every local edit to the default file was a production SEO
change. The Angular convention fails safe instead.

Three runtime settings stay as process environment variables, because they
are properties of the deployment rather than of the build:

```bash
PORT=4000 TRUST_PROXY_HOPS=1 SITE_STAGING=0 node dist/african-web/server/server.mjs
```

`SITE_STAGING=1` suppresses canonicals, hreflang and the real sitemap so a
staging box cannot publish production URLs to a crawler.

## Backend

The app talks to the API at **https://api.africadawah.org** through one
relative prefix, `/api/v1` (see `src/app/core/api.service.ts` for why it is
relative and never absolute — the HTTP transfer cache only matches if the
server and the browser ask for the same URL). Something has to give that
relative path an origin, and which something depends on how the app runs:

| Where | File | Applies to |
| --- | --- | --- |
| Dev server proxy | `proxy.conf.mjs` | `ng serve` (`npm start`) |
| SSR/Express proxy | `src/server.ts`, from `environment.apiUrl` | `node dist/african-web/server/server.mjs` |
| Contract tripwire | `scripts/check-contract.mjs`, `API_ORIGIN` env | `npm run check:contract` |

Under `ng serve` the proxy covers both halves — the browser’s requests and
the SSR pass’s own, which resolve against the dev server’s host and come
back in through it. `src/server.ts` only rewrites the Host to loopback in a
production build.

`/files/*` sits outside the `/api/v1` prefix on the backend and is proxied
to the same origin (`files.africadawah.org` does not resolve).

### Testing admin write paths against a local API

**`npm start` (`ng serve`) talks to production by default** — every publish,
undo, save, delete or upload you try through it changes the live site at
africadawah.org. To exercise a write path safely, point the dev-server proxy
at a local `africa_api` instead:

1. In `../africa_api` (its own README has the full detail):
   ```bash
   docker compose up -d
   npm run migrate
   npm run start:dev
   ```
   This brings up MySQL + MailHog, applies the schema, and starts the API on
   `http://localhost:3900`.
2. Here, with `API_TARGET` set before `npm start` (PowerShell — this project
   develops on Windows):
   ```powershell
   $env:API_TARGET='http://localhost:3900'; npm start
   ```
   `proxy.conf.mjs` reads `API_TARGET` and falls back to the production URL
   when it's unset, so a plain `npm start` behaves exactly as before.

**Scope of `API_TARGET`:** it only redirects `ng serve`'s own `/api` and
`/files` proxy entries — i.e. the browser's requests. It does **not** change
`environment.ts`'s `apiUrl`, which stays `https://api.africadawah.org`. That
constant is shared with `src/server.ts` (its own `/api`/`/files` proxy for
the built server, and the one SSR-side `fetch()` in `resolveFromApi` for
redirect-map lookups) and with `scripts/check-contract.mjs`. In practice,
under `ng serve` with `API_TARGET` set, most of a page's data comes from the
local API, but that one redirect lookup on the server side still quietly
reads production — read-only, so it's safe, but worth knowing if a response
looks like it's mixing sources. `environment.production.ts` (the real
deploy) is never affected by any of this.

## Brand assets

Source logos live outside this repo, at `../../designs/logo/`:
`homeafrican-logo-horizontal.svg` and `homeafrican-logo-vertical.svg`
(2000×2000, brand teal `#304f50` and sand `#baa87e`).

What ships in `public/` is derived from them, not copied:

- `logo-sprite.svg` — `#lg-mark`, `#lg-text`, `#lg-text-mono`, referenced by
  `<app-logo>` through `<use>`.
- `favicon.ico` (16/32/48), `favicon.svg`, `apple-touch-icon.png` — the mark
  in sand on a teal tile. The `.ico` that used to be here was the Angular
  CLI default, byte-for-byte.

All of them are in `UNHASHED_PUBLIC_ASSETS` in `src/server.ts`, which caps
them at a 1-hour cache: `outputHashing` never fingerprints copied assets, so
their URLs never change and a long cache would be unclearable.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests (`@angular/build:unit-test`, running [Vitest](https://vitest.dev) against jsdom), use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
