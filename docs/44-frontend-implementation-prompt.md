# 44 — Frontend implementation prompt (cloud session)

**For:** a Claude Code cloud session on `lotfi029/african_web` · **Implements:** doc 42 rev. 2 (`42-frontend-update-plan.md`) · **Date:** 2026-09-29

## Before you start the cloud session (Lotfi, ~5 minutes)

The cloud session only sees what is pushed to GitHub. It can't see your Windows machine, your `D:\Freelance\AfricanHome\docs` folder or anything uncommitted.

1. **Push the Phase 1 work in progress.** In `repos/african_web`, commit the side-nav fix and specs that are on `fix/phase1-admin-nav-video`, then `git push -u origin fix/phase1-admin-nav-video`.
2. **Put the plan into the repo.** Copy `docs/42-frontend-update-plan.md` and this file into `african_web/docs/`. Commit them on `main` as "docs: frontend plan 42 + implementation prompt 44", or on a small `docs/frontend-plan` branch that you merge first.
3. **Give the session access to both repos**:
   - `lotfi029/african_web` (read/write)
   - `lotfi029/african_api` (read, and clone rights so it can run the API locally)
4. **Network allowlist** for the session: the npm registry, GitHub, the Playwright browser download host (or use a pre-installed Chromium), Docker Hub if Docker is available, and the OS package mirror (apt). `api.darafrica.org` is optional and read-only.
5. **Backend state the session relies on:** `african_api` `main` (`cb65f3c` or later) is deployed, and the doc 41 schema is imported on production. If the backend close-out (`chore/backend-closeout`) or the site rename (`chore/site-name`, both repos) has merged by the time the session starts, the session rebases onto them. It does **not** do the rename itself.

Then paste everything below the line as the first message of the cloud session.

---

# Task: implement doc 42 (frontend update) for darafrica.org

You are working in `lotfi029/african_web`: Angular 22 (zoneless, signals, OnPush), SSR through `@angular/ssr` + Express 5 (`src/server.ts`), and the client-rendered admin under `/admin/**`.

**The spec** is `docs/42-frontend-update-plan.md` (rev. 2) in this repo. Read it completely before writing code. Also read the repo's `README.md`.

**The backend** is `lotfi029/african_api` (NestJS). Its `openapi.json` and `src/beneficiaries/*` are the ground truth for request and response shapes. Where doc 42 and the backend code disagree, the backend wins: follow the code and note the difference in the PR.

**The goal** is to implement doc 42 Phases 1–5 as **five pull requests**, verified the way this prompt describes, then report back. Don't merge anything.

## 1. Hard rules

1. **Never write to production.**
   - No `POST`, `PUT`, `PATCH` or `DELETE` to `https://api.darafrica.org`.
   - No admin login against it.
   - No production credentials, and don't ask for any.
   - Reading public production GET endpoints to compare shapes is allowed.
   - Every admin and write-path test runs against **a local API** (§2).
2. **Git:**
   - One branch and PR per phase, as listed in §3.
   - Never push to `main`, and never merge.
   - Commit messages in the repo's existing style, each ending with the attribution trailer your environment provides.
   - Keep commits small and focused, several per phase.
3. **Stack the phases so each PR has a small diff.**
   - Phase 2 branches from Phase 1's branch, Phase 3 from Phase 2's, and so on, and each PR targets the previous phase's branch.
   - When Lotfi merges one, rebase the rest onto `main`.
   - Say in every PR description which PR it stacks on.
4. **The spec's ground rules are binding** (doc 42 §0):
   - no inline `style="…"` (CSP)
   - `admin.css` must stay under its 24 kB build budget, so new admin UI goes in component `styleUrl`s
   - no filled `transform`/`opacity` animations on admin containers
   - class prefixes `adm-` / `bn-` / `thm-`
   - every user-facing string in `core/i18n-strings.ts`, in **Arabic and English**
5. **Don't change the backend repo.**
   - If you find a backend bug or missing field, write it up in the phase's PR under "Backend follow-ups", with the file, line and a proposed fix.
   - A tiny fix to the mock (§2.3) is fine.
6. **Don't do the site rename.** «جمعية الدعوة والتعليم باللغات الأفريقية» is handled in a separate PR (`chore/site-name`). If it lands on `main` while you work, rebase. Use `dict().name` / `dict().short` rather than hard-coded names anywhere you add a title.
7. **Stay in scope.** Implement what doc 42 says.
   - A small fix you need in a file you're already editing is fine; call it out.
   - Anything else goes into the report as a finding.
8. **When blocked,** do all the preparatory work you safely can, write down exactly what's blocked and why, and continue with the next independent item. Don't guess on anything irreversible.

## 2. Environment setup (do this first, and report what worked)

### 2.1 Frontend

- Node 22 LTS (the repo's CI pins 22; production runs 24), then `npm ci`.
- Playwright Chromium for the harness: `npx playwright install chromium`. If download is blocked, use a system Chromium through `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` or the harness's own option, and say which you used.
- **Baseline:** `npm test` and `npm run build` on the Phase 1 branch before you change anything. Record the results.

### 2.2 A local API (preferred)

Clone `lotfi029/african_api` next to this repo (`../african_api`) and run it locally against a local database. **It must never point at production.** Every command that touches the API or its database runs with an explicit env: `DB_HOST=127.0.0.1`, a local port, and `NODE_ENV=development`. Take the variable list from `.env.example`, and the values from its CI workflow (`.github/workflows/ci.yml`).

Before starting the API, print `DB_HOST` and abort if it isn't `127.0.0.1` or `localhost`. Don't create or rely on a `.env` that could point elsewhere; pass everything through the process env.

1. **Database, in this order of preference:**
   - Docker `mariadb:11.8`, the engine production runs.
   - Docker `mysql:8`.
   - `apt-get install mariadb-server`, started locally.
2. **Load the API's data:**
   - Run `npm ci && npm run build && npm run migrate`. With `NODE_ENV=development`, this applies `migrations/dev/003_dev_sample.sql`: dev fixtures and a dev account, **local only**.
   - Set `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` to local throwaway values you generate. Keep them only in the process env or a git-ignored scratch file. Never commit or print them.
3. **Start it:** `node dist/main.js` on port 3900 (`PORT=3900`), with a local `STORAGE_ROOT` directory.
4. **Beneficiaries test data:** through the local admin API, create at least 6 beneficiary posts:
   - published and draft
   - with and without text
   - 0, 1 and 5+ attachments, mixing images and PDFs (upload small generated PNGs and minimal PDFs, and give each image Arabic alt text)
   - rating, country and programme set on some posts
   - 2 featured
   - two posts with the same `publishedOn`, to check the prev/next ordering

   Write this as a re-runnable seeding script under `scripts/dev-seed-beneficiaries.mjs` in **this** repo. Commit it with Phase 5; it only ever talks to `API_ORIGIN`, which must be local.

### 2.3 Fallback: a mock API (only if 2.2 is impossible in this environment)

Write `scripts/dev-mock-api.mjs`, a small Express server on port 3900 that serves fixtures for:
- every public endpoint the app calls
- the admin endpoints the new screens call: login/session, the CRUD for `beneficiaries` and its `attachments` sub-resource, media list/upload, preview-token, settings, overview
- `/files/:publicId[/:variant]` with the same headers as the real `files.controller.ts`, including `?inline=1` and the removed CSP

Take the shapes from `../african_api/openapi.json`, from `src/beneficiaries/public-beneficiary.ts`, and from a read-only GET of production `/api/v1/home`. Remember the API's `LocaleInterceptor` collapses `…Ar/…En` pairs on public routes, not on `/admin`.

If you use the mock, say so prominently in every PR. Any write-path claim is then "verified against the mock", not "verified against the API".

### 2.4 Point the frontend at the local API

- **`ng serve`:** `proxy.conf.mjs` already reads `API_TARGET`. Run with `API_TARGET=http://localhost:3900`.
- **The SSR server:** `src/server.ts` hard-codes `const API_ORIGIN = environment.apiUrl` (~L23), so a local SSR build always proxies to production.
  - As the first commit of Phase 1, change it to `process.env['API_ORIGIN'] || environment.apiUrl`, with a comment.
  - Production behaviour doesn't change, because the env var isn't set there.
  - From then on, test SSR with `npm run build && API_ORIGIN=http://localhost:3900 npm run serve:ssr:african-web`.
- **`check:contract`:** `API_ORIGIN=http://localhost:3900 npm run check:contract`. For the admin group, use `ADMIN_TEST_EMAIL`/`ADMIN_TEST_PASSWORD` set to your local throwaway admin.
- **`check:responsive`:** `BASE_URL=http://localhost:4000`, the SSR port, and `ADMIN_STATE` produced by a local login.

## 3. Phases

For each phase: implement the doc 42 section, add or adjust tests, run the phase's verification (§4), push the branch, and open the PR with the description template in §5.

### Phase 1 — `fix/phase1-admin-nav-video` (continue the existing branch; PR → `main`)

Doc 42 "Phase 1":

- **Already on the branch:** the side-nav active-group fix and its specs. Keep them, and review them against doc 42 §1(a).
- **Sidebar:** `admin.css` makes the sidebar sticky with a flex column and a scrolling nav (§1 b/c). `navEntries` → `computed()`. Add the admin hit-test to the harness.
- **Logout** pinned in `.adm-side-foot`, with `loggingOut` + `finalize()`, and `AdminAuthService` clearing the user on both paths. Add **all** the new icons now: `logout sun moon download external share chevron`.
- **YouTube Error 153:** `helmet({ referrerPolicy: { policy: 'strict-origin-when-cross-origin' } })` in `server.ts`, and the iframe attributes in `hero.component.ts` and `library-list.component.ts`.
- **The `API_ORIGIN` override** from §2.4.
- **Acceptance:**
  - All four group toggles work after scrolling at 1280px.
  - Logout sits at the bottom of the desktop column and the phone drawer.
  - The SSR response carries `Referrer-Policy: strict-origin-when-cross-origin`.
  - The hero iframe carries the new attributes.
  - Whether the video actually plays can only be judged on production. List it under "Needs Lotfi".

### Phase 2 — `feat/cta-language-links` (stacks on Phase 1)

Doc 42 "Phase 2":

- **Hero CTA** uses `settings().ctaUrl`, same tab, falling back to the router link.
- **Admin Hero screen:** fields for `ctaUrlAr` / `ctaUrlEn`, with the https hint. A `400` shows as a field error.
- **Shared `targetFor()`** in `core/nav-data.ts`, unit-tested.
- **Language strip:** chips link to the filtered library; a language with 0 items shows "soon". Add the `home.langSoon` string.
- **Gate page:** a language with library items opens its library. Otherwise it keeps the external `url` or the disabled state. When both exist, a separate "Visit site ↗" link.
- **Library page:** the heading names the language, with a "clear filter" chip. `SideNavEntry.queryParamsHandling` keeps `?itemLang=` across the type links.
- **Types:** `SiteSettings.ctaUrl`, `Language.libraryCounts`.
- **`check-contract.mjs`:** add those keys.

### Phase 3 — `feat/responsive-pass` (stacks on Phase 2)

Doc 42 "Phase 3". **The admin dashboard on phones comes first**, as the client asked.

- **Harness first:**
  - Widths 360, 390, 768, 820, 1024, 1280 and 1440, plus 844×390.
  - Tap targets checked at every width ≤ 820.
  - The header hit-test.
  - Input font size ≥ 16px at ≤ 820.
  - Admin screens before public routes, with at least one editor dialog opened.
  - Screenshots saved to `tmp/screens/<width>/…`, which is git-ignored and never committed.
- **The iOS zoom fix:** `.sidenav-filter-input` and `.md-split textarea` get `16px` at ≤ 820.
- **Work through the doc 42 "Admin phone pass" table** screen by screen, then the public pages.
- **Breakpoints:** the scale is 480/760/1000/1280, and the admin drawer switch moves to 1000px. Migrate rules as you touch them; don't do a big-bang rewrite.
- **Fluid sizing:** `clamp()`, `100dvh`, and `aspect-ratio` on media.
- **Acceptance:** the extended harness passes on every route and width, for both the admin and the public site. The PR lists each fix with a before/after note: what was wrong, at which width, and what changed.

### Phase 4 — `feat/dark-theme` (stacks on Phase 3)

Doc 42 "Phase 4":

- **Semantic tokens,** replacing the hard-coded colours in `components.css` and `admin.css`.
- **Dark values** under `:root[data-theme="dark"]`, plus the `prefers-color-scheme` copy.
- **`public/theme-init.js`,** render-blocking in `<head>`. It is same-origin, so it's allowed by `script-src 'self'`; no inline script.
- **`core/theme.service.ts`,** defaulting to **system (follow the device)**, with a `matchMedia` listener. The toggle cycles light → dark → system, and choosing system removes the stored value.
- **Toggles** in the header `.acts`, the phone menu and the admin sidebar footer.
- **Special cases:** the logo in `currentColor`, the partner-logo plate, and the manual list in doc 42 §4.5.
- **The harness runs in both themes,** with a **WCAG AA contrast check** that fails the run on any text pair under 4.5:1 (3:1 for large text).
- **Acceptance:** no flash of the wrong theme on a hard reload (test with the device set to dark), zero contrast failures, and the `admin.css` size stated in the PR.

### Phase 5 — `feat/beneficiaries-web` (stacks on Phase 4)

Doc 42 "Phase 5", all of it, including **§5.7**:

- **Public pages:**
  - Routes `/:lang/beneficiaries` and `/:lang/beneficiaries/:slug`.
  - The list with cards (rating, country, programme, attachment badges) and "Load more".
  - The post page:
    - the resolver distinguishes `notFound` (sets 404 through `RESPONSE_INIT`) from `error` (keeps 200)
    - `?preview=` is forwarded
    - `body` via `[innerHTML]`
    - the image lightbox: RTL-aware keys, swipe, focus restored on close
    - PDF rows with *View ↗* (`?inline=1`, new tab) and *Download*
    - share buttons
    - prev (newer) / next (older)
    - SEO with `og:image`
- **Home and navigation:**
  - The home teaser from `/home` `beneficiaries.latest`.
  - The nav item **المستفيدون / Beneficiaries** in the header, phone menu and footer.
  - The page heading `h1` **المستفيدون**.
- **Sitemap:** `'beneficiaries'` in `STATIC_ROUTES`, plus an async per-post list from `/beneficiaries/slugs` with a ~1.5s timeout and a static fallback.
- **Admin:**
  - The route, and a nav entry in the `home` group with a count.
  - The screen on the kernel, with the full field table from doc 42 §5.5: rating as a `select` with a `transform` to `null` or a number, and the slug editable after the first save.
  - Preview through `mintPreviewToken(api, 'beneficiary_posts', id)`, after extending `PreviewCollection`.
  - `inline-editor` `saved` → `output<Record<string, unknown>>()`, emitting the saved row. The Beneficiaries screen keeps the dialog open after a new post's first save.
  - The attachments panel in the new `[adm-editor-extra]` slot: list, attach through `asset-picker`, caption on blur, ↑/↓ via `POST …/reorder`, detach with a confirm, and the "3 / 20" counter.
  - `error-messages.ts` gets `ATTACHMENT_EXISTS` and `ATTACHMENT_LIMIT`, plus the two field-specific `PUBLISH_BLOCKED` messages.
- **Media library:** track the "file in use" list by `u.entity + ':' + u.id`.
- **Types** exactly as doc 42 §5.6: public types collapsed (`title`, `caption`, …), admin types keep both languages.
- **`check-contract.mjs`:** beneficiary list, detail and attachment keys, plus `beneficiaries` on `/home`.
- **§5.7 in `server.ts`:**
  1. **Inline PDFs:** move the `/api` and `/files` proxies directly above `helmet()`, so an inline PDF reaches the browser without this server's CSP.
  2. **Redirects:** look up a locale-prefixed path without its prefix, add the prefix back to the target, await the lookup for detail paths on the first visit, and give "no redirect" answers a ~10-minute TTL.
- **The seeding script** from §2.2.
- **Acceptance:** the manual end-to-end script in doc 42 "Tests and QA" passes against the local API, run as a Playwright script (`scripts/e2e-beneficiaries.mjs`, committed) as far as it can be automated:
  - create a post with 3 images + 1 PDF
  - the editor stays open after the first save
  - reorder, preview, publish
  - anonymously: card, page, lightbox
  - `?inline=1` through the **SSR server** has `Content-Disposition: inline` and **no** `Content-Security-Policy`
  - rename the slug, and the old `/ar/beneficiaries/<old>` redirects
  - unpublish, and the page returns 404

  Do this in Arabic and English, light and dark, at 390 and 1280px.

## 4. Verification for every phase (all green before you open the PR)

- `npm test`, with new unit tests for everything listed under doc 42 "Tests and QA" that belongs to the phase.
- `npm run build`, with no new budget warnings. State the `admin.css` size.
- `API_ORIGIN=http://localhost:3900 npm run check:contract`, admin group included.
- `npm run check:responsive` against the SSR build, from Phase 3 onward with the extended harness, in both themes from Phase 4 onward.
- A browser check of the changed screens (Playwright screenshots in `tmp/`, never committed). Describe what you looked at in the PR.
- Nothing in the diff contains a secret, a production URL used for writes, or an inline `style=` attribute. Grep for `style="` and `[style.` in your diff.

## 5. PR description template

```
## What
<doc 42 section(s) implemented, in 3–6 bullets>

## Stacks on
<previous PR or "main">

## Verification
- npm test: <pass count>
- build: <ok; admin.css N kB>
- check:contract (local API): <result>
- check:responsive: <routes × widths × themes, result>
- Browser check: <screens looked at>
- Backend used: <local API on MariaDB 11.8 | MySQL 8 | mock>

## Deviations from doc 42
<each one with the reason, or "none">

## Backend follow-ups
<file:line + proposed fix, or "none">

## Needs Lotfi
<real-device checks, production-only checks, decisions>
```

End each PR description with the attribution line your environment provides.

## 6. Final report back to Lotfi (in chat, when all five PRs are open)

1. **Status table:** one row per phase, with the PR link, the verification summary, and done / partial / blocked.
2. **How the backend was run:** the database engine and version, or mock. Mention anything that behaved differently from production.
3. **Needs Lotfi:**
   - The merge order: 1 → 2 → 3 → 4 → 5, rebasing as you go. Mention the `chore/site-name` interaction if it's still open.
   - Production checks after each deploy:
     - after Phase 1: the video plays, and the `Referrer-Policy` header is present
     - after Phase 5: *View ↗* a PDF in Chrome, Firefox and Safari; an old slug redirects on `darafrica.org`
   - Real-device checks: an iPhone with Safari and one Android, running the admin on the phone.
   - Any decision you couldn't make.
4. **Findings outside scope,** each in one line with its file:line.
