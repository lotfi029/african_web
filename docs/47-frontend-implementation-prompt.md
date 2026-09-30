# 47 — Frontend implementation prompt: doc 46 in `african_web`

Written 30 Sep 2026. Paste everything from "# Task" down into a Claude Code session opened in `D:\Freelance\AfricanHome\repos\african_web`, the same kind of local session that built the backend PRs #9 and #10.

## Before you start (Lotfi, 2 minutes)

1. `git -C D:\Freelance\AfricanHome\repos\african_web fetch origin && git switch main && git pull --ff-only`. Local `main` is several PRs behind: #4–#8 are merged on GitHub.
2. `git -C D:\Freelance\AfricanHome\repos\africa_api fetch origin`. The session runs the API from `origin/feat/pages-licensing-contact-donate`, which contains #7, #8, #9 and #10.
3. Docker Desktop running, for the local MySQL on port 3307.
4. Doc 46 is in `D:\Freelance\AfricanHome\docs\` (the canonical copy, with "Backend contract as built"). Don't use the older copy in `Claude outputs\`.

---

# Task: implement doc 46 in `african_web` (darafrica.org frontend)

Read `../../docs/46-frontend-media-and-admin-nav-plan.md` in full first. **Its "Backend contract as built" section wins** wherever it differs from the rest of doc 46 or from this prompt. Also read `../../docs/45-backend-media-previews-plan.md` §1 and §B/§E for the why.

## 1. Hard rules

- **Four draft PRs, never merged, never pushed to `main`.** Branch names and bases are in §3.
- **No production writes, and no production reads beyond public GETs.** Never read `.env.production.local` of either repo. The frontend's SSR server must proxy to the **local** API in every test (`API_ORIGIN=http://localhost:3900`).
- **The local API must never point at production.** Lotfi's `africa_api/.env` points at Hostinger. Don't use it:
  - pass every variable through the process env, from a git-ignored scratch file (as the backend session did);
  - before starting the API, print `DB_HOST` and abort unless it is `127.0.0.1` or `localhost`.
- **No new design system, no new data layer.** Build with `african_web`'s own pieces: `components.css` tokens, `.ph` page head, `app-img`, `app-dialog`, `ApiService`, the `dict()` strings, the admin kernel (`collection-table`, `inline-editor`, `asset-picker`). ta3lom.sa's code (`D:\Freelance\ELAMS\repos\ta3lom-web`) is a reference for layout, order and behaviour only (doc 46 decision 7).
- **Don't copy ta3lom's content**: its licence number, phone numbers, address, map point.
- **Budgets:** `admin.css` stays under 16 kB warning / 24 kB error; new admin styles go in component stylesheets. `pdfjs-dist` must never enter the public bundle.
- **Both themes, both languages, RTL first.** The existing harness gates (overflow, tap targets, 16px inputs, header hit-test, contrast AA) must stay green.
- **Node:** build and test on the latest Node and on Node 24 (Hostinger) before each PR; report both.

## 2. Environment

### 2.1 Local API with migrations 009 and 010

```
cd ../africa_api
git worktree add ../africa_api-web-test origin/feat/pages-licensing-contact-donate   # don't disturb Lotfi's checkout
cd ../africa_api-web-test
docker compose up -d db            # MySQL 8 on 127.0.0.1:3307
```

Env for every command (scratch file, git-ignored, never printed): `NODE_ENV=development DB_HOST=127.0.0.1 DB_PORT=3307 DB_USER=root DB_PASSWORD=root DB_NAME=homeafrican_web47 PORT=3900 STORAGE_ROOT=<scratch dir>` plus the rest from `.env.example` / `ci.yml`, and throwaway `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`.

Then `npm ci && npm run build && npm run db:reset && npm run migrate && node dist/main.js`. A separate database name keeps Lotfi's local `homeafrican` untouched.

- The dev fixture (003) loads 48 assets whose files **don't exist** in your `STORAGE_ROOT`. That's useful: it reproduces production's broken images exactly. Keep it for C1.
- `site_settings.licence_no` is empty in the fixture, so 010 seeds no licence. Set one through `PUT /admin/settings` **before** creating any licence, to test the "seeded primary" path, or create licences directly.

### 2.2 Frontend

- `npm ci`. Baseline on `main` before any change: `npm test`, `npm run build`. Record both.
- `ng serve`: `API_TARGET=http://localhost:3900 npm start`.
- SSR: `npm run build && API_ORIGIN=http://localhost:3900 npm run serve:ssr:african-web` (port 4000). Test every PR on SSR, not only `ng serve`: CSP, the `/files` proxy and hydration only behave for real there.
- Harness: `BASE_URL=http://localhost:4000 npm run check:responsive -- --public --admin` with `ADMIN_STATE` from a local login (`-- --login`).
- Contract: `API_ORIGIN=http://localhost:3900 npm run check:contract`, admin group with the throwaway admin.

## 3. Branches and scope

| # | Branch | Base | Doc 46 sections | Needs API |
|---|---|---|---|---|
| 1 | `fix/media-fallback` | `main` | C1, C4 | none (works against production shapes) |
| 2 | `feat/admin-nav-redesign` | `main` | D | none |
| 3 | `feat/thumbnails` | branch 1 | C2, C3 | #9 |
| 4 | `feat/pages-licensing-contact-donate` | branch 3 | F1–F4 | #10 |

Do them in this order. Branches 1 and 2 are independent and can ship to production before the API PRs merge.

### 3.1 `fix/media-fallback` (C1, C4)

- **C1 `app-img`:** as doc 46 C1: a `failed` signal from `(error)`; the post-hydration check `img.complete && img.naturalWidth === 0` in `afterNextRender` (the `error` event is not replayed); reset on `publicId` change; the `kind` input for typed placeholders (`generic | video | audio | podcast | pdf | person | logo`), same box so nothing shifts.
  - Specs: a 404 renders the placeholder; an error that happened before hydration is caught; a new `publicId` retries.
  - Proof: against the local API with the fixture, `/ar`, `/ar/library/videos` and the admin library table show placeholders, never a broken-image icon or alt text. Screenshot before/after.
- **C4 fixes:**
  1. Hero play icon: `.vid .play app-icon{display:block;width:22px;height:22px}`; `.mcard .play-o` icon to 22px.
  2. Hero poster: **not in this PR.** There is no poster field in the API, and loading `i.ytimg.com` would add a third-party request and a CSP change. List it under "Follow-ups" in the PR.
  3. Gate title «البيت الأفريقي»: find where it comes from. It is `site_settings.gate_title_ar` (data), so no code: put it under "Needs Lotfi". If any hard-coded copy exists, rename it.
  4. Footer duplicate phone: de-duplicate channels by `type + value` in `footer.component.ts`, and list the data fix under "Needs Lotfi".
  5. Hero top padding on phones: remove the doubled section padding on `.hero`.
  6. Footer links 40px tall below 820px.
- Harness addition: fail a page when any visible `img` has `complete && naturalWidth === 0` after load.

### 3.2 `feat/admin-nav-redesign` (D)

Doc 46 §D in full: the one-gutter rule, dark thin scrollbar with `color-scheme: dark` and `scrollbar-gutter: stable`, scroll fades, group rows as real 44px buttons with icons, indented items with the rail, the sand-rail active style with `aria-current`, focus ring, search with clear/highlight/empty state and `/` shortcut, group icons via `buildAdminNav`, reduced-motion aware animation. Styles in `side-nav.component.css`; only the shell rules in `admin.css`. The public side navs (library, governance) must look exactly as before: everything scoped under `.sidenav-adm`.

- Harness addition (doc 46 D3): every row inside the scroller's content box ±1px; nav text contrast on `--teal-900`.
- Screenshots: AR/EN, 1280 and 390, light and dark, a group open with an active item, mid-filter, scrolled to the middle. Include one from Windows Chrome if you can, since the white scrollbar showed there.

### 3.3 `feat/thumbnails` (C2, C3)

Uses API #9. Contract in doc 46 "Backend contract as built".

- **Types:** `previewReady: boolean` on the public and admin asset types; `check-contract.mjs` asserts it on a document's asset and on a library cover.
- **C2 thumbnails:** the table in doc 46 C2. `audio-row` becomes `56px 1fr auto` with the cover under the play button (keep the 44px target; at ≤380px the duration drops under the title). PDF previews (`previewReady`) on governance documents, meeting attachments and beneficiary PDF rows, `object-fit: contain`, portrait 48×64 in lists; the icon or `pdf` placeholder otherwise.
- **C3 PDF previews in the admin:**
  - `pdfjs-dist` lazy-loaded in its own chunk, only from the admin (`asset-picker` and media library upload). Pin a version that builds with the current Angular/esbuild; copy its worker into `public/` via `angular.json` assets so it is `'self'`.
  - After a PDF upload succeeds: render page 1 at 1200px wide → PNG → `PUT /admin/media/:id/preview` (multipart `file`). On failure, a toast; the upload still counts.
  - The preview URL can be cached for up to an hour by the browser (the API sends `max-age=3600` for PDF variants). After a successful preview upload, show it in the admin with a `?v=<Date.now()>` suffix so the editor sees the new one immediately.
  - "Create missing previews" button (admin only): PDFs with `previewReady === false`, one at a time, progress «7 / 24», stop on the first 401, continue past individual failures and list them at the end.
  - CSP: test on the SSR server. Add `worker-src 'self' blob:` to the policy **only** if pdf.js needs it, and say which in the PR.
- **Refresh cover** in the library editor, shown when the item's `sourceType` is youtube/soundcloud/spotify. Handle 409 `COVER_NOT_REFRESHABLE`, 502 `ARTWORK_UNAVAILABLE` (toast: «تعذر جلب الصورة من المصدر؛ الغلاف لم يتغير»), 200 → refresh the row.
- **Integrity** in the media library, **admin role only** (editors get 403, so don't call it for them): "Missing files (n)" filter, a red chip per asset, and the `usedBy` list linking to each owner's admin screen.
- **`error-messages.ts`:** `PREVIEW_NOT_PDF`, `COVER_NOT_REFRESHABLE`, `ARTWORK_UNAVAILABLE`, in Arabic and English.
- Proof: the fixture's dead covers show the placeholder; "Refresh cover" on a fixture YouTube item brings a real cover back (network permitting; say if it was unreachable); a PDF uploaded in the admin gets its preview and shows it on `/ar/governance/...`.

### 3.4 `feat/pages-licensing-contact-donate` (F1–F4)

Uses API #10. Read the ta3lom-web sources listed in doc 46 §F before building each page.

- **F1 licensing** `/:lang/governance/licensing`: data `GET /licences` → `{ data }`. The primary band, the «جميع التراخيص» grid (1 / 2 from 760 / 3 from 1000), PDF preview or image or PDF icon in the 4:3 thumb, «أساسي» chip, dates formatted at noon UTC, loading/error/empty states. Actions:
  - View: image → `app-dialog` lightbox; PDF → `/files/:publicId?inline=1` in a new tab with «(تفتح في نافذة جديدة)» in the accessible name.
  - Download: `/files/:publicId?download=1&name=<title>`, a plain link, for images and PDFs alike. Check it passes through the SSR server's `/files` proxy with its query string intact.
  - New entry «التراخيص» / "Licences" in the Governance dropdown, phone menu and governance side nav. The footer's and contact aside's licence number link here.
- **F2 contact** `/:lang/contact`: the form (with `messageType`, the existing honeypot and `formRenderedAt`), the aside (channels `dl`, licence number, social, map with directions), page head and states as doc 46 F2.
  - **3 posts per hour per IP** on the API: design your tests around it (restart the local API to reset it).
  - Map iframe built from numbers only; `frame-src` gets `https://www.openstreetmap.org` and `https://www.google.com` in `server.ts`. Verify no CSP errors in the console on the SSR server.
  - Header «تواصل معنا», phone menu and footer link to `/contact`; the home section keeps the channels and a «أرسل رسالة» button, and loses the form.
- **F3 donate** `/:lang/donate`: page head, donation products (no donate button while `features.donations` is false), `settings.donateNote` in `.prose` (already sanitised HTML), a contact line; with nothing to show, the page head only. Header «تبرع» button only if the 1000px header still fits (the harness decides).
- **F4 admin:**
  - **Licences** screen on the kernel (group الحوكمة): fields, «اجعله الأساسي» (`PATCH /:id/primary`), primary chip with delete and un-mark disabled plus a tooltip, reorder, PDF preview on upload via the C3 helper. Errors: `PUBLISH_BLOCKED` (`field: 'assetId'`), `PRIMARY_REQUIRED`, `ALT_TEXT_REQUIRED`.
  - **Site settings:** the map card (`location` object as one field; lat/lng/zoom/labels/provider radio; live preview; «إزالة الموقع» sends `location: null`), the «طريقة التبرع» markdown pair, and `licenceNo`/`authorityAr`/`authorityEn` read-only with a link «تعديل من التراخيص» whenever a primary licence exists (read it from `GET /admin/licences`). Still send them unchanged on save; a changed value gets 409 `MANAGED_BY_LICENCE`, shown on that field.
  - **Inbox:** type column, `?type=` filter, a chip on complaints.
  - `error-messages.ts`: `PRIMARY_REQUIRED`, `MANAGED_BY_LICENCE`.
- Routes into `server.ts` `STATIC_ROUTES` and the sitemap; SEO title/description/canonical per page.
- `check:contract`: `/licences`, `/licences/primary` (404 allowed), `/home` `settings.location` and `settings.donateNote`.
- `check:responsive`: the three routes in both languages, all sizes, both themes.
- Side-by-side screenshots with ta3lom.sa's three pages at 390 and 1280 (Arabic), plus darafrica in dark.

## 4. Verification for every PR (all green before opening it)

1. `npm test` and `npm run build` on the latest Node and on Node 24. State `admin.css` size and the public main-bundle size (it must not grow from pdf.js).
2. `check:contract` against the local API.
3. `check:responsive` on the SSR server, public and admin, both themes.
4. The PR-specific proofs above, with screenshots in the PR.
5. No console errors (CSP or otherwise) on the pages you touched, on the SSR server.

## 5. PR description template

```
## What
## Doc 46 sections covered / deviations (with why)
## Verification
- npm test / build: latest Node vX ✔, Node 24 ✔
- check:contract ✔  check:responsive ✔ (N checks)
- admin.css N kB, main bundle N kB (before N kB)
- Screenshots: …
## Backend used
local africa_api at <sha> (feat/pages-licensing-contact-donate), MySQL 8, dev fixture
## Needs Lotfi
## Follow-ups
```

## 6. What to hand back

Four draft PR links, each with its verification block; the list of "Needs Lotfi" items across all four; and any place the backend contract turned out wrong (don't change the backend, report it).
