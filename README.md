# african-web

The Angular 22 front end for Home African / darafrica, server-side rendered with `@angular/ssr` behind an Express host (`src/server.ts`).

## Project docs

The numbered planning/decision/checklist docs referenced throughout this codebase (`docs/20-…`,
`docs/35-…`, etc. — search comments for `docs/`) live one level up from this repo, at `../../docs/`,
shared with the `africa_api` repo. There is no `docs/` directory inside `african_web` itself.

## Backend

The app talks to the API at **https://api.darafrica.org** through one relative
prefix, `/api/v1` (see `src/app/core/api.service.ts` for why it is relative and
never absolute). Three separate places forward that prefix, each covering a
different way of running the app — change the origin in all three, or none:

| Where | File | Applies to |
| --- | --- | --- |
| Dev server proxy | `proxy.conf.json` | `ng serve` (`npm start`) |
| SSR/Express proxy | `src/server.ts` (`API_ORIGIN`) | `node dist/african-web/server/server.mjs` |
| Contract tripwire | `scripts/check-contract.mjs` (`API_ORIGIN`) | `npm run check:contract` |

The last two read the `API_ORIGIN` environment variable first, so a deploy can
point at a different backend without a rebuild:

```bash
API_ORIGIN=https://api.darafrica.org PORT=4000 node dist/african-web/server/server.mjs
```

`/files/*` sits outside the `/api/v1` prefix on the backend and is proxied to the
same origin.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request to `main`:
`npm ci`, `npm test`, then a production `npm run build` (the only configuration
that enforces the bundle budgets), and uploads `dist/african-web` as an artifact.

`.github/workflows/api-contract.yml` runs `npm run check:contract` against the
live backend daily and on demand. It is deliberately not part of the
push/PR gate: it asserts things about the *backend*, so a failure there usually
means the API drifted, not that the last commit broke something. Override the
target with the `API_ORIGIN` repository variable or the workflow-dispatch input.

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
