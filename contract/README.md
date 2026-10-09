# API contract snapshot

`api-main.openapi.json` is a copy of africa_api's `openapi.json` **as it is on the API's `main` branch**,
which is what production runs (a merge to the API's `main` deploys it).

CI runs `npm run check:contract:spec` (`scripts/check-contract-spec.mjs`) on every push and PR. It
fails when this app calls a route, uses a method or sends a request field that the snapshot doesn't
have, which means this web build needs an API change that isn't live yet. Deploying it anyway is
what broke partner saves on 7-9 Oct 2026 (AFRICA-FIX): web doc 52 went out against an API without
doc 51, and every save was `400 unrecognized_keys`.

## The routes it checks

`scripts/contract-manifest.mjs` (`ROUTES`) lists every method + path the app calls and the fields
each write sends. When a change adds a call or a field, add it there. A kernel screen's form fields
are checked against `ROUTES` by `src/app/features/admin/kernel/contract-manifest.spec.ts`, so a new
form field that isn't in the manifest fails `npm test`.

## Bumping the snapshot

Only **after** the API change is merged to the API's `main` (and its database bundle imported, see
the API's `DEPLOYMENT-HOSTINGER.md`):

```bash
npm run contract:bump                          # copies ../african_api/openapi.json (check out main there first)
npm run contract:bump -- /path/to/openapi.json
npm run contract:bump -- --github              # fetches lotfi029/african_api@main with gh (gh auth login)
npm run check:contract:spec
git add contract/api-main.openapi.json && git commit -m "contract: bump to african_api@<sha>"
```

Never bump from an API branch that isn't merged: the snapshot would then claim production has
routes it doesn't, and the check would pass for exactly the deploy it exists to stop.

The live check, `npm run check:contract` (`scripts/check-contract.mjs`), still runs daily against
production (`.github/workflows/api-contract.yml`) and checks response shapes the spec doesn't describe.
