# 42 — Frontend update plan (`repos/african_web`)

**Date:** 2026-09-29 · **Status:** implementation plan (rev. 2) · **Companion:** `41-backend-update-plan.md`

This plan covers the frontend side of the September change requests: the Angular 22 app (zoneless, signals, OnPush), its SSR server (`src/server.ts`), and the client-rendered admin under `/admin/**`.

**Rev. 2** re-checks the first draft against two things: the backend that was actually built (`africa_api` branches `feat/beneficiaries` + `fix/beneficiaries-review`), and the current `african_web` code. The first draft had these mismatches:

- **Public type names were wrong.** The API's `LocaleInterceptor` collapses every `…Ar/…En` pair on public routes, so the frontend receives `title`, `excerpt`, `personName`, `caption`, and so on (§5.6).
- **Three fields were missing:** rating, country and programme were added in the backend (§5.2, §5.3, §5.5).
- **The inline editor closes on save and emits nothing**, so the attachments panel could never appear right after a new post is created (§5.5).
- **The kernel's `number` field can't clear a value back to `null`**, so rating needs a `select` plus a `transform` (§5.5).
- **The post resolver must tell a 404 apart from an API failure.** Otherwise a short API outage is served to crawlers as "page not found" (§5.3).
- **`check:contract` and `check:responsive` point at production by default**, and neither knows the new endpoints yet (§0, Phase 3).
- **The media library's usage list** hits duplicate `track` keys when a post uses the same file as its cover and as an attachment (§5.5).
- **The per-post sitemap** needs an async fetch inside a sync handler (§5.4).
- Open questions that have been answered are now written in.

| # | Request | Where | Effort | Status |
|---|---|---|---|---|
| 1 | Admin sidebar group toggles don't respond | `side-nav.component.ts`, `admin.css`, `admin-shell.component.ts` | 0.5 day | **in progress** on `fix/phase1-admin-nav-video` (side-nav part done, uncommitted) |
| 2 | Logout button at the bottom of the sidebar | `admin-shell.component.ts`, `admin.css`, `icon.component.ts` | 0.25 day | to do |
| 3 | Home-page video errors (YouTube Error 153) | `server.ts`, `hero.component.ts`, `library-list.component.ts` | 0.25 day | to do |
| 4 | "Start your learning journey" → african.byenah.com | `hero.component.ts`, admin Hero screen | 0.25 day | to do, needs API |
| 5 | Clicking a language opens that language's library | `language-strip.component.ts`, `library-list.component.ts`, `side-nav.component.ts` | 0.5 day | to do, needs API |
| 6 | Responsive on all devices | CSS + `scripts/responsive-check.mjs` | 2–3 days | to do |
| 7 | Dark theme | `tokens.css`, `components.css`, `admin.css`, new `ThemeService` | 3–4 days | to do |
| 8 | **Beneficiaries** page and admin screen | new public pages + admin screen + `server.ts` | 5.5 days | to do, needs API |
| — | QA on devices, both themes, both languages | | 1 day | |
| | **Total** | | **≈ 13.5–15.5 days** | |

## 0. Ground rules

**From docs/39 (still binding):**

- **No inline `style="…"` attributes.** The CSP nonce covers `<style>` elements only.
- **`admin.css` fails the build at 24 kB.** New admin UI gets its own component `styleUrl`.
- **No filled `transform`/`opacity` animations on admin containers** (see the `.adm-main` note in `admin.css`).
- **Prefix new global class names:** `adm-` for admin, `bn-` for Beneficiaries, `thm-` for the theme toggle.
- **Every user-facing string goes in `core/i18n-strings.ts`**, in Arabic and English.

**Local setup (the defaults all point at production):**

- `npm start` proxies to `https://api.darafrica.org` (`proxy.conf.mjs`, `environment.ts`). Point it at the local API (`repos/africa_api`, port 3900) before trying any write path.
- `npm run check:contract` hits `https://api.darafrica.org` unless `API_ORIGIN` is set. Until the doc 41 backend is deployed, run it as `API_ORIGIN=http://localhost:3900 npm run check:contract`.
- `npm run check:responsive` uses `BASE_URL` (default `http://localhost:4200`, which is `ng serve`, which proxies to production). For anything that touches the new API, run it against `npm run build && npm run serve:ssr:african-web` with `API_ORIGIN` pointed at the local API.

**Before every push:** `npm test`, `npm run build`, `check:contract`, `check:responsive`. Pushing to `main` redeploys darafrica.org.

**Backend gate for Phases 2 and 5:** in production, the doc 41 SQL bundle (`scripts/darafrica-production-005-007.sql`) must be imported and the API deployed **before** the frontend that reads `ctaUrl`, `libraryCounts` or `/beneficiaries` ships.

---

## Phase 1 — Bug fixes (≈ 1 day, one branch: `fix/phase1-admin-nav-video`)

### 1. Sidebar group toggles don't respond

Three causes:

| # | Cause | File | Status |
|---|---|---|---|
| a | `isOpen()` ORed in `activeSectionKey() === key`, so the group holding the current screen could never close | `shared/ui/side-nav/side-nav.component.ts` | done on the branch: an effect opens the active group once per navigation, the stored state is merged, and specs are added |
| b | At ≥940px, `.adm-side .sidenav` is `position:sticky; top:20px`, while the public `.hdr` above it is sticky (`top:0; z-index:50`, 84px). After a scroll, the top ~64px of the nav sits under the header, and clicks land on the header | `layout/admin-shell/admin.css`, `styles/components.css:2` | to do |
| c | The sticky nav has no height limit or scroll of its own, so an opened group grows below the fold | `admin.css` | to do |

Also make `navEntries` in `admin-shell.component.ts` a `computed()`. It is a plain arrow function today, which rebuilds all 29 entries on every change detection.

**Fix (b)+(c): `admin.css`**

```css
@media(min-width:940px){            /* becomes 1000px with the breakpoint change in Phase 3 */
  .adm-side{position:sticky;top:var(--hdr-h);align-self:start;height:calc(100dvh - var(--hdr-h));
            display:flex;flex-direction:column;overflow:hidden}
  .adm-side app-side-nav{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}
}
.adm-side .sidenav{position:static}   /* replaces the old sticky top:20px */
@media(max-width:939.98px){ .adm-side.open{display:flex;flex-direction:column} }
```

**Tests**

- `side-nav.component.spec.ts`: already extended on the branch.
- `scripts/responsive-check.mjs`: at 1280px, scroll the admin page 600px. Then `document.elementFromPoint()` at the centre of every `.sidenav-grp-btn` must return that button.

### 2. Logout button at the bottom of the sidebar

```html
<aside class="adm-side" …>
  <div class="who">…</div>
  <app-side-nav … />
  <div class="adm-side-foot">
    <!-- Phase 4 adds <app-theme-toggle /> here -->
    <button type="button" class="adm-logout" (click)="logout()" [disabled]="loggingOut()">
      <app-icon name="logout" /> {{ dict().admin.logout }}
    </button>
  </div>
</aside>
```

```ts
readonly loggingOut = signal(false);
logout(): void {
  this.loggingOut.set(true);
  this.auth.logout()
    .pipe(finalize(() => { this.loggingOut.set(false); void this.router.navigateByUrl('/admin/login'); }))
    .subscribe({ error: () => {} });   // signed out locally even if the API call fails
}
```

- **CSS:** `.adm-side-foot{margin-top:auto;border-top:1px solid rgba(255,255,255,.12);padding:12px 0 calc(12px + env(safe-area-inset-bottom))}`. The button is 44px tall and full width.
- **Signed-out state:** check that `core/admin-auth.service.ts` clears its `user()` signal on both success and error of `logout()`.
- **Icons:** add `logout` to `shared/ui/icon/icon.component.ts`. The set today is `audio video podcast image doc users cal plan chart shield globe mail heart gear home file msg grid tag play pause`. Phases 4 and 5 also need `sun`, `moon`, `download`, `external`, `share`, `chevron`, so add them all in one go.

### 3. Home-page video doesn't play (YouTube Error 153)

The console lines the client pasted are warnings from YouTube's own `base.js`, not the failure. The cause is helmet 8's default `Referrer-Policy: no-referrer`, which `src/server.ts` never overrides. YouTube's embed refuses to play without a referrer ([Simon Willison, TIL](https://til.simonwillison.net/youtube/fixing-153-embed)).

```ts
// src/server.ts (~L172)
app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: { /* unchanged */ },
}));
```

Both iframes need the same attributes: the hero intro video (`features/home/sections/hero.component.ts`) and the library player (`features/library/library-list.component.ts:118`).

```html
<iframe [src]="…" [title]="…"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen></iframe>
```

**Verify on production:**

- `curl -I https://darafrica.org/ar` shows the new header.
- The intro video plays in Chrome, Safari iOS and Android Chrome.
- A SoundCloud item and a Spotify item in the library still play.

---

## Phase 2 — Navigation (≈ 0.75 day, needs the API from doc 41 §1–2)

### 4. "Start your learning journey" → african.byenah.com

`/home` → `settings.ctaUrl` is already collapsed per locale by the API. Arabic pages get `https://african.byenah.com/ar` and English pages `https://african.byenah.com/en`. The value is `null` when unset.

```html
<!-- features/home/sections/hero.component.ts -->
@if (settings().ctaUrl; as url) {
  <a class="btn btn-primary" [href]="url">{{ settings().ctaLabel || dict().nav.library }} <span class="arr">→</span></a>
} @else {
  <a class="btn btn-primary" [routerLink]="['/', locale(), 'library', 'audios']">…as today…</a>
}
```

- **Tab:** same tab (the requested "redirect"). A new tab is a one-attribute change: `target="_blank" rel="noopener"`.
- **Types:**
  - `api-types.public.ts`: `SiteSettings.ctaUrl: string | null`.
  - `api-types.admin.ts`: `ctaUrlAr`, `ctaUrlEn` on the admin settings type.
- **Admin Hero screen** (`features/admin/settings/settings-form.component.ts`, `section: 'hero'`):
  - Add "رابط الزر (عربي) / Button link (Arabic)" and "Button link (English)" under the label fields, `dir="ltr"`, with the hint "يجب أن يبدأ بـ https:// / Must start with https://".
  - The API returns `400 VALIDATION_FAILED` for anything else. The settings form already shows field errors through `core/api-field-errors.ts`.
  - Settings are saved with `PUT /admin/settings`.
- **`scripts/check-contract.mjs`:** add `'ctaUrl'` to `SITE_SETTINGS_KEYS`.

### 5. Clicking a language opens its library

`/home` → `languages[].libraryCounts` is `{ audio, video, podcast, image }` (published items). `/languages` returns the same field. The strip gets its languages from `/home` (`home.component.ts` → `<app-home-language-strip [languages]="p.languages">`), so it needs no extra request.

- **`features/home/sections/language-strip.component.ts`:**

  ```ts
  readonly targetFor = (l: Language) => (['audio', 'video', 'podcast', 'image'] as const).find((t) => l.libraryCounts[t] > 0);
  ```

  ```html
  @if (targetFor(lang); as t) {
    <a [routerLink]="['/', locale(), 'library', t + 's']" [queryParams]="{ itemLang: lang.code }" [attr.dir]="lang.direction">{{ lang.nativeName }}</a>
  } @else {
    <span class="langs-soon" [attr.dir]="lang.direction" [attr.title]="dict().home.langSoon">{{ lang.nativeName }}</span>
  }
  ```

  The strip's "all languages" button (`langsGo`) keeps going to `/gate`. Add `home.langSoon` («قريبًا» / "Coming soon") to both dictionaries.
- **`features/library/library-list.component.ts`:** when `itemLang` is set, the heading reads e.g. *المكتبة — Hausa*, with a "all languages" chip that clears the filter.
- **Keep the filter when switching type:**
  - The library's side-nav entries (`sideNavEntries`, ~L280) are `routerLink` arrays with no query params.
  - Add an optional `queryParamsHandling?: 'merge' | 'preserve'` to `SideNavEntry` and bind it on both `<a>` branches of `side-nav.component.ts`.
  - The library passes `'preserve'`.
- **Types:** `api-types.public.ts`: `Language.libraryCounts: Record<LibraryItemType, number>`.
- **`check-contract.mjs`:** add `'libraryCounts'` to the language keys.
- **Gate page** (`features/gateway/gate.component.ts`): **decided, same rule as the strip.**
  - A language **with library items** links to its library: `['/', locale(), 'library', targetFor(lang) + 's']` with `?itemLang=code`.
  - A language **without items** keeps today's behaviour: an external link to `lang.url` when set, otherwise the disabled button.
  - The gate already fetches `GET /languages`, which carries `libraryCounts`, so it needs no extra request.
  - Move `targetFor()` into `core/nav-data.ts` so the strip and the gate share one implementation. Unit-test it once there.
  - If a language has both library items and a `url`, show the external site as a small secondary «زيارة الموقع ↗» / "Visit site ↗" link under the card. It must be a separate element, never nested inside the card's own `<a>`.

---

## Phase 3 — Responsive (2–3 days)

docs/39 measured zero horizontal overflow at 375, 768 and 1280px. The remaining problems sit **between** those widths and in the admin.

**Found in the code**

- **Breakpoints:** 17 different ones in `components.css` (560, 600, 620, 640, 700, 760, 800, 820, 900, 920, 980, 1000px, …), plus six in `admin.css` (600, 760, 780, 820, 940, 1100).
- **940–999px in the admin shows no public navigation.** The public header switches to its burger below 1000px, `admin.css` hides that burger inside the admin, and the admin bar only shows below 940px.
- **Landscape phones (844×390)** get the desktop dialog, whose body is capped at `68vh` (≈ 265px).
- **The harness today** (`scripts/responsive-check.mjs`) runs **3 widths** (375, 768, 1280), checks tap targets **only at 375px**, and has no hit-test.

**Work**

1. **One breakpoint scale: 480 / 760 / 1000 / 1280px.**
   - Document it at the top of `tokens.css`.
   - Migrate rules section by section as they are touched.
   - Move the admin drawer switch from 940 to **1000px**.
2. **Test net first.** Extend `responsive-check.mjs`:
   - Widths: 360, 390, 768, 820, 1024, 1280, 1440, plus 844×390 landscape.
   - Tap targets at every width ≤ 820.
   - A header hit-test: no interactive element covered by `.hdr` or `.adm-bar`.
   - Routes: add the Beneficiaries routes once they exist (Phase 5).
   - Screenshots per route and width, saved for review.
   - Wire it into the repo's CI once it passes locally.
3. **Page-by-page pass** from the screenshots:
   - Home (every section and the footer).
   - Library: 4 types, with and without `itemLang`.
   - Governance: 8 pages and a meeting detail.
   - Gate and 404.
   - Admin: shell, overview, table ↔ cards, editor dialog, media library, mail settings.
4. **Fluid sizing:**
   - `clamp()` for `h1`/`.h2`.
   - `100dvh` in place of the `74vh` full-height areas (`.adm`, `.login` in `admin.css`).
   - `aspect-ratio` on media cards and embeds.
5. **Real devices:** iPhone Safari, one Android Chrome, one iPad in both orientations, in Arabic and English.

---

## Phase 4 — Dark theme (3–4 days)

`tokens.css` already holds the palette, so this is mostly a token refactor of about **70 hard-coded hex colours** and **about 60 `rgba()` values** in `components.css` and `admin.css`.

### 4.1 Semantic tokens

| Token | Light (today) | Used for |
|---|---|---|
| `--bg` | `#FFFFFF` | page background |
| `--surface` | the `#fff` literals | cards, panels, dialogs, inputs, table rows |
| `--surface-2` | `--paper` | alternating sections, hover rows |
| `--text` / `--text-2` / `--muted` | `--ink` / `--ink-2` / `--muted` | body, secondary, hints |
| `--line` / `--line-2` | as today | borders, rules |
| `--accent` / `--on-accent` | `--teal` / `#fff` | links, primary buttons |
| `--header-bg` | `rgba(255,255,255,.82)` | sticky header, admin bar |
| `--overlay` | `rgba(27,46,46,.45)` | dialog and drawer scrims |
| `--sh-1..3` | as today | shadows (much softer in dark) |

### 4.2 Dark values

- Put the dark values under `:root[data-theme="dark"]`.
- Copy them into `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` for visitors who haven't chosen.
- Direction: a deep teal-black page, a slightly lighter surface, lightened teal for links, sand unchanged, and `color-scheme: dark`.
- **Every text pair must pass WCAG AA (4.5:1).** Add a contrast check to the harness.

### 4.3 No flash, no CSP break

- **`public/theme-init.js`:** a tiny same-origin script loaded render-blocking in `<head>` of `src/index.html`. It reads the saved choice from `localStorage` (inside `try/catch`) and sets `data-theme` before first paint. `script-src 'self'` already allows it.
- **Why not a cookie:** a cookie read in `server.ts` would make SSR HTML vary per visitor, and the HTML is already `private, no-store`, so there is nothing to gain.
- **`core/theme.service.ts`:**
  - Holds a signal: `'system' | 'light' | 'dark'`.
  - Writes `localStorage`, sets `data-theme`, and updates `<meta name="theme-color">`.
  - Touches the DOM only in the browser (`isPlatformBrowser`).

### 4.4 Toggle UI

- **Public header** (`.acts` in `layout/header/header.component.ts`): a sun/moon icon button next to `EN/عربي`.
  - 44×44px, with `aria-pressed`.
  - Labels «الوضع الداكن» / "Dark mode".
  - The same control goes in the phone menu `.mnav`.
- **Admin:** in `.adm-side-foot` (Phase 1), above Logout.
- **Default: follow the device setting (decided).**
  - A first visit, or any visitor who never touched the toggle, gets `system`: no `data-theme` attribute, and the `prefers-color-scheme` rules apply.
  - The toggle then cycles light → dark → system.
  - Choosing "system" again removes the stored value.
  - While on `system`, the icon follows the live device setting through a `matchMedia` listener.

### 4.5 Special cases

- **Logo:** the logo sprite (`shared/ui/logo/`, `public/logo-sprite.svg`) switches its fills to `currentColor`.
- **Partner logos:** they get a light plate in dark mode.
- **Check by hand:** focus rings, disabled buttons, toasts, `.md-prev`, empty states, `.pill.ok/.draft/.warn`, the admin table hover, `.adm-note.warn`.
- **Budget:** check the `admin.css` size after `npm run build`.

---

## Phase 5 — Beneficiaries (المستفيدون) (≈ 5.5 days, needs the API from doc 41 §3)

The admin writes each beneficiary's feedback as a **post**. A post has text (Arabic/English Markdown) and up to 20 **attachments**, which are **images** or **PDFs**. The posts show as **cards**, and **each post has its own page**. There is no public submission.

### 5.1 Routes (`app.routes.ts`, children of the `:lang` shell, before `**`)

| URL | Component | Rendering |
|---|---|---|
| `/ar/beneficiaries` | `BeneficiariesListComponent` | SSR |
| `/ar/beneficiaries/:slug` | `BeneficiaryPostComponent` + `beneficiaryPostResolver` | SSR; real 404 for unknown or unpublished slugs |

The existing `{ path: '**', renderMode: RenderMode.Server }` in `app.routes.server.ts` covers both.

### 5.2 List page: cards

**API:** `GET /api/v1/beneficiaries?page&limit&itemLang` returns `{ data: BeneficiaryCard[], total, page, limit }`. It is newest first, 12 per page by default, and 48 at most.

```
┌─────────────────────────────────┐
│        cover image 16:10        │   coverAsset (the API already falls back to the
│                    [▣ 3] [PDF 1]│   first image attachment); else a sand block with initials
├─────────────────────────────────┤
│ (AH) Amina Hassan · Nigeria     │   personName · country
│      Hausa course graduate      │   personRole
│ ★★★★★  دورة الهوسا              │   rating (if set) · programme (if set)
│ Title of the post, max 2 lines  │
│ Excerpt, clamped to 3 lines…    │   excerpt (the API derives it from the text when empty)
│ 12 Sep 2026        Read more →  │
└─────────────────────────────────┘
```

- **Header:** `h1` **المستفيدون** / *Beneficiaries* (decided), with a one-line lede under it. There is no separate eyebrow, because it would repeat the title.
- **Grid** (`.bn-grid`): 1 column < 760px, 2 columns ≥ 760px, 3 columns ≥ 1000px.
- **The card:**
  - It is one `<a class="bn-card">`, so there is one tab stop per card.
  - `<app-img [publicId] [alt] [sizes]>` sits in a fixed `aspect-ratio` box, and the component builds the `srcset` itself.
  - Badges come from `attachmentCounts` (`image` / `doc` icons).
  - Stars are decorative, with the rating given as text for screen readers (`aria-label="5 / 5"`).
- **Paging:** *Load more*, the same pattern as `library-list.component.ts`. Use `app-empty-state` for empty and error states.
- **Language filter (optional):** `app-filter-pills` with `?itemLang=`, shown only when at least two languages appear.

### 5.3 Post page: one page per post

**API:** `GET /api/v1/beneficiaries/:slug[?preview=<token>]` returns a `BeneficiaryPost`. For an unknown slug, or for an unpublished post without a valid token, it returns `404 NOT_FOUND`.

```
Home › Beneficiaries › Title
[Hausa]  12 September 2026   ★★★★★
Title of the post                                      (h1)
(AH) Amina Hassan — Hausa course graduate · Nigeria · دورة الهوسا
──────────────────────────────────────────
Text: `body` (HTML already rendered and sanitised by the API)
──────────────────────────────────────────
Images (3)   [img] [img] [img]   → lightbox: ‹ ›, caption, 2 / 3
Files (1)    [PDF] Certificate · 1.2 MB   [View ↗] [Download]
──────────────────────────────────────────
[Copy link] [WhatsApp] [Share…]
‹ Previous post (newer)                   Next post (older) ›
            ← All beneficiaries
```

- **Resolver** (`features/beneficiaries/beneficiary-post.resolver.ts`):
  - Calls `ApiService.get('/beneficiaries/' + slug, { preview })`, passing the route's `preview` query param when present.
  - Maps a **404** to `{ notFound: true }`, and any **other** error to `{ error: true }`.
  - For `notFound`, the page renders the not-found content and sets `RESPONSE_INIT.status = 404`, like `not-found.component.ts` does.
  - For `error`, it renders an `app-empty-state` error and keeps the status at 200, so a short API outage is never served to crawlers as a missing page.
  - Don't copy `homeResolver`'s blanket `catchError(() => of(null))`: it can't tell these two cases apart.
- **Preview:** this is the first public page that honours `?preview=`. The page response is already `private, no-store`, because `server.ts` sets it on all HTML, and the API skips its cache for `preview`. The editor's session cookie also lets the draft's images load, because `/files` serves unpublished assets to signed-in users.
- **Text:**
  - `<div class="bn-body" [innerHTML]="post.body">`.
  - The API allows only `h2–h4, strong/b, em/i, ul/ol/li, blockquote, a, code/pre, p, br`, so style exactly those, in both directions.
  - `body` is `null` for a post that has only attachments.
- **Images:** `attachments` whose `asset.kind === 'image'`, in order, as a grid of `<app-img>` with captions. Clicking one opens a lightbox (`features/beneficiaries/image-lightbox.component.ts`) built on `app-dialog` (`[wide]="true"`, which becomes a bottom sheet on phones):
  - `<app-img sizes="100vw">` with the caption and a "2 / 5" counter.
  - ‹ › buttons, 44px.
  - Arrow keys that respect RTL (in Arabic, ← is *next*).
  - Swipe via pointer events.
  - Focus returns to the thumbnail on close.
- **PDFs:** `attachments` whose `asset.kind === 'pdf'`. Each row shows the `doc` icon, the caption (or «ملف PDF» / "PDF document"), and the size from `asset.sizeBytes`, formatted with a helper added to `core/format.ts`. Then:
  - **View ↗** → `/files/<publicId>?inline=1` in a new tab. This needs the `server.ts` change in §5.7.
  - **Download** → `/files/<publicId>` with the `download` attribute. The API sends `Content-Disposition: attachment; filename="<publicId>.pdf"`.
- **Share:**
  - Copy link, with a toast.
  - WhatsApp (`https://wa.me/?text=`).
  - `navigator.share` where available.
- **Previous / next:** `prev` is the next-**newer** post and `next` the next-**older** one, matching the list order. Each has `{ slug, title }` or is `null`.
- **SEO:**
  - `SeoService.set({ title, description: excerpt ?? '', path: '/beneficiaries/' + slug, locale, image })`.
  - `SeoService` adds the locale and origin to `path`.
  - `image` = `environment.siteOrigin + '/files/' + coverAsset.publicId + '/full'`.
  - Skip `image` when there is no cover.
- **Language chip:** when `languageCode` is set, it links to that language's library with the Phase 2 logic. The language's name comes from `/languages` or the resolved `/home` data.

### 5.4 Home teaser, navigation, sitemap

- **`features/home/sections/beneficiaries-teaser.component.ts`:**
  - Reads `p.beneficiaries.latest` from the `/home` payload.
  - The API picks the 3 newest featured posts, or the 3 newest posts when none is featured.
  - Place it after `<app-home-news>` in `home.component.ts`. It renders nothing when the list is empty.
- **Navigation:** add **المستفيدون / Beneficiaries** to:
  - the header `.nav`, after Governance (`layout/header/header.component.ts`)
  - the phone menu `.mnav`
  - the footer (`layout/footer/footer.component.ts`)

  Check the header at 1000–1120px in the harness, because it gets one more item.
- **Sitemap:**
  - Add `'beneficiaries'` to `STATIC_ROUTES` in `src/server.ts` (~L384).
  - For per-post URLs, the `/sitemap.xml` handler is synchronous today. Make it `async`, fetch `GET ${API_ORIGIN}/api/v1/beneficiaries/slugs` with a ~1.5s timeout (like `resolveFromApi`), and fall back to the static list on any error.
  - Use each row's `updatedAt` as `<lastmod>`.

### 5.5 Admin screen

**Route and nav**

- `features/admin/admin.routes.ts`: `{ path: 'beneficiaries', loadComponent: () => import('./beneficiaries/beneficiaries.component').then(m => m.AdminBeneficiariesComponent) }`
- `features/admin/admin-nav-data.ts`: `{ key: 'beneficiaries', group: 'home', path: ['beneficiaries'], icon: 'heart', collection: 'beneficiary_posts' }`, right after `news`. The count comes from `/admin/overview`, which already lists every publishable table.
- `i18n-strings.ts`: `admin.menu.beneficiaries` = المستفيدون / Beneficiaries.

**`features/admin/beneficiaries/beneficiaries.component.ts`:** modelled on `home/news.component.ts`, `collection="beneficiaries"` (→ `/admin/beneficiaries`).

- **Table:** title (primary; `personNameAr` as `secondary`), `publishedOn` (`mono`), featured ★, and the publish switch. It is publishable, not sortable.
- **Search:** the kernel `q` covers title, person name, excerpt **and** body.
- **Editor fields (`FieldDef[]`):**

  | Field | Kind | Notes |
  |---|---|---|
  | `titleAr` / `titleEn` | text | Arabic required (≤ 191) |
  | `personNameAr` / `personNameEn` | text | Arabic required |
  | `personRoleAr` / `personRoleEn` | text | e.g. «خريج دورة الهوسا» |
  | `countryAr` / `countryEn` | text | optional |
  | `programmeAr` / `programmeEn` | text | the course or programme; optional |
  | `rating` | **select** `'' \| 1..5` | See the `transform` note below |
  | `languageCode` | select | options from `GET /languages`, plus "—" (`''` → `null`) |
  | `publishedOn` | date | required; defaults to today |
  | `isFeatured` | checkbox | «اعرضه في الصفحة الرئيسية» / "Show on the home page" |
  | `coverAssetId` | asset (`assetKind: 'image'`) | optional; the API rejects a PDF cover (400) |
  | `excerptAr` / `excerptEn` | textarea | hint: "Leave empty to use the start of the text" |
  | `bodyAr` / `bodyEn` | markdown (full) | the **text** of the post (≤ 100,000 chars) |
  | `slug` | text, edit only, `dir="ltr"` | lower-case letters, digits and hyphens; `slugs` is reserved |

  - **Why `rating` is a select:** `buildBody()` (`kernel/collection-config.ts:90`) turns an empty `number` field into `undefined`. A PATCH then omits the key, so a rating could never be cleared.
  - **The `transform`:** use a `select` with options `''` and `1`–`5`, and pass the editor a `transform` that maps `rating` to `null` or `Number(value)`. The API's zod schema needs a number, and the `<select>` gives a string.
- **Preview:** `mintPreviewToken(api, 'beneficiary_posts', id)`. Add `'beneficiary_posts'` to `PreviewCollection` in `features/admin/kernel/preview-link.ts:4`, and update that file's comment, which says no public page reads `?preview=`. Then open `/<locale>/beneficiaries/<slug>?preview=<token>`.
- **Open page:** `publicPageHref(locale, 'beneficiaries')`.

**Keep the editor open after the first save.** `kernel/inline-editor.component.ts` emits `saved` as `output<void>()`, and the screens then close the dialog. A new post would close before any attachment can be added.

- Change it to `output<Record<string, unknown>>()` and emit the API response (the saved row). Existing screens ignore the value, so they don't change.
- In the Beneficiaries screen, on the first save of a new post, set `editing` to the returned row with `isNew = false`, so the dialog stays open and the attachments panel appears.

**Attachments panel: `features/admin/beneficiaries/attachments-panel.component.ts` (+ `.css`)**

- **Mount:** inside the editor dialog, through a new optional slot in `inline-editor.component.ts`: `<ng-content select="[adm-editor-extra]" />` after the fields. Other screens project nothing.
- **No id yet:** «احفظ المنشور أولًا ثم أضف الصور والملفات» / "Save the post first, then add images and PDFs".
- **API:** no new service methods are needed. `AdminApiService`'s collection methods work on the sub-resource path `beneficiaries/${postId}/attachments`:

  | Action | Call | API |
  |---|---|---|
  | list | `api.list('beneficiaries/' + id + '/attachments')` | `GET` → rows with the asset joined, in order |
  | attach | `api.create(…, { assetId, captionAr?, captionEn? })` | `POST` → appended at the end |
  | caption | `api.update(…, attId, { captionAr, captionEn })` | `PATCH /:id` |
  | reorder | `api.reorder(…, [{ id, sortOrder }])` | `POST /reorder` (bare array, like the kernel) |
  | detach | `api.remove(…, attId)` | `DELETE /:id`, which removes the row only; the file stays in the media library |

  Wrap them in a small typed helper if you want. The admin responses are not locale-collapsed, so they carry `captionAr` and `captionEn`.
- **Rows:**
  - A thumbnail (`app-img`) or the PDF badge.
  - `asset.originalName` (admin only), a kind badge, and the size.
  - Caption inputs for both languages, saved on blur.
  - ↑ / ↓ buttons (42px).
  - Remove, with a confirm dialog.
- **Add:** «إضافة صور أو ملفات PDF» opens `kernel/asset-picker.component.ts` with no `kindFilter` (`[open]`, `(picked)="attach($event)"`, `(close)`). The picker already asks for Arabic alt text before an image can be picked, and the API enforces it too (`409 ALT_TEXT_REQUIRED`).
- **Counter:** "3 / 20". The add button is disabled at 20.
- **Errors:** `core/error-messages.ts` gets two new entries (both `409`):
  - `ATTACHMENT_EXISTS`: «هذا الملف مرفق بالفعل.» / "This file is already attached."
  - `ATTACHMENT_LIMIT`: «الحد الأقصى 20 مرفقًا لكل منشور.» / "A post can have at most 20 attachments."
- **`PUBLISH_BLOCKED` feedback:** the generic message is too vague here, so show a specific one for each `field`:
  - `field: 'bodyAr'` (publishing, or saving while published): «أضف نصًا أو مرفقًا واحدًا على الأقل قبل النشر» / "Add text or at least one attachment before publishing."
  - `field: 'attachments'` (removing the last attachment of a published post with no text): «ألغِ نشر المنشور أو أضف نصًا قبل حذف آخر مرفق» / "Unpublish the post or add text before removing its last attachment."
- **Refresh:** after every attachment change, call the overview store's refresh too, if it caches counts.

**Media library: one fix it now needs.**

- A post that uses the same file as its cover **and** as an attachment appears twice in the "file in use" list, with the same `id`.
- `features/admin/media/media-library.component.ts` (~L129) tracks `u.id`, which throws Angular's duplicate-key warning.
- Track `u.entity + ':' + u.id` instead.
- The new `entity` values are `beneficiary_posts` and `beneficiary_post_attachments`. Only `label` (the post title) is printed, so nothing else changes.

### 5.6 Types (`core/api-types.public.ts` / `core/api-types.admin.ts`)

**Public types use the collapsed names**, because the API's `LocaleInterceptor` merges every `…Ar/…En` pair into one field for the requested locale, falling back to Arabic. Reuse the existing `MediaAsset` type, which is already collapsed (`alt`).

```ts
// api-types.public.ts
export interface BeneficiaryCard {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;          // plain text, never HTML
  personName: string;
  personRole: string | null;
  country: string | null;
  programme: string | null;
  rating: number | null;           // 1..5
  languageCode: string | null;
  publishedOn: string;             // YYYY-MM-DD
  isFeatured: boolean;
  coverAsset: MediaAsset | null;   // cover, else first image attachment
  attachmentCounts: { image: number; pdf: number };
}

export interface BeneficiaryAttachment {
  id: string;
  caption: string | null;
  asset: MediaAsset;               // kind: 'image' | 'pdf'
}

export interface BeneficiaryNeighbour { slug: string; title: string; }

export interface BeneficiaryPost extends BeneficiaryCard {
  body: string | null;             // sanitised HTML
  attachments: BeneficiaryAttachment[];
  prev: BeneficiaryNeighbour | null;   // newer
  next: BeneficiaryNeighbour | null;   // older
}

// additions to existing types
//   Language.libraryCounts: Record<LibraryItemType, number>
//   SiteSettings.ctaUrl: string | null
//   HomePayload.beneficiaries: { latest: BeneficiaryCard[] }
```

**Admin types** keep both languages. `AdminBeneficiaryPost` mirrors the entity:

- every `…Ar/…En` pair
- `rating`, `languageCode`, `coverAssetId`, `publishedOn`
- `isPublished`, `isFeatured`, `slug`, `createdBy`
- the timestamps

`AdminBeneficiaryAttachment` is `{ id, postId, assetId, captionAr, captionEn, sortOrder, asset: AdminMediaAsset }`. The settings type gets `ctaUrlAr` and `ctaUrlEn`.

**`scripts/check-contract.mjs`:**

- Add key lists for the list, detail and attachment shapes above, plus `beneficiaries` on the home payload.
- Add checks for `GET /beneficiaries` and for one detail. Skip the detail check with a warning when the list is empty, as the script already does for meetings.

### 5.7 `server.ts` changes the Beneficiaries pages depend on

Found in the review of the doc 41 backend. Neither shows up in the API's smoke tests, which call the API directly.

**1. "View ↗" is blocked by this server's CSP.** `app.use(helmet(...))` (~L172) runs before the `/files` proxy (~L217). Every proxied file response therefore gets this server's CSP, including `object-src 'none'`. The API removes its own CSP from `?inline=1` PDF responses, but this server adds one back.

- **Fix:** move the two `createProxyMiddleware` lines (`/api`, `/files`) above `app.use(helmet(...))`. Those responses are never HTML, and the API sets its own security headers.
- **Place them directly before helmet.** Nothing is registered between helmet and the proxies today. The two `app.use` middlewares above helmet (~L106 and ~L138) stay ahead of the proxies, exactly as now.
- **Test:** *View* a PDF in Chrome, Firefox and Safari **through the SSR server** (`npm run build`, then `npm run serve:ssr:african-web`), not `ng serve`.

**2. Old post links don't redirect after a slug rename.** The API stores `/beneficiaries/<old>` → `/beneficiaries/<new>`. The same happens for `/news/…`, `/library/items/…` and `/products/…`. Visitors request `/ar/beneficiaries/<old>`, and the redirect middleware (~L320–380) needs an exact match.

- **Locale prefix:** for a path starting with `/ar/` or `/en/`, also look up the path without the prefix, and put the prefix back on the target (`/ar` + `toPath`).
- **First visit:** `REDIRECT_LAZY_LOOKUP` is off unless its env var is set, and when it is on, the lookup is fire-and-forget, so the first visitor gets a 404.
  - Only for locale-prefixed detail paths (`^/(ar|en)/(beneficiaries|news|library/items|products)/[^/]+/?$`): await `resolveFromApi` (1.5s timeout) before `next()`, and redirect on a hit.
  - The API caches `/redirects/resolve` under the `redirects` tag and clears it on every slug rename, so this costs little.
- **Negative cache:** `RESOLVED_REDIRECTS` keeps "no redirect" answers until a restart. Give them a ~10-minute TTL.

**API side:** done in `fix/beneficiaries-review`.

---

## Tests and QA

- **Unit (vitest, `npm test`):**
  - side-nav (done on the branch)
  - language-strip target type, including a language with 0 items
  - hero CTA: external link when `ctaUrl` is set, router link when it isn't
  - `ThemeService` (system/light/dark, storage throws)
  - lightbox RTL arrow keys
  - the post resolver: 404 → `notFound`; 500 → `error`
  - the rating `transform`: `''` → `null`, `'5'` → `5`
  - attachments panel: list/attach/caption/reorder/detach calls, disabled at 20, and the two 409 messages
  - inline editor: `saved` emits the response
- **Harness (`check:responsive`):** every route at every width, in light and dark, with the header hit-test and the contrast check.
- **Contract (`check:contract`):** against the local API first, then production after the backend deploy.
- **Manual script before each deploy:**
  - **Admin shell:** collapse and expand every group after scrolling, and sign out from the phone drawer.
  - **Video, CTA and languages:**
    - The intro video plays.
    - The CTA opens `/ar` from Arabic pages and `/en` from English pages.
    - Three language chips open the right filtered library, and switching type keeps the filter.
  - **Beneficiaries end to end:** create a post with 3 images + 1 PDF, rating, country and programme. Then:
    - The editor stays open after the first save.
    - Reorder the attachments.
    - Preview the draft.
    - Publish the post.
    - Anonymously: open the card, the lightbox and *View* the PDF, then *Download* it and share the link.
    - Rename the slug; the old link redirects.
    - Unpublish the post; its page returns 404.
  - **Everything above:** in Arabic and English, light and dark, on a phone and on a desktop.

## Delivery order

| Phase | Branch | Ships | Depends on |
|---|---|---|---|
| 1 | `fix/phase1-admin-nav-video` (in progress) | sidebar, logout, video | — |
| 2 | `feat/cta-language-links` | CTA link, language → library | API deployed with doc 41 §1–2 **and** DB bundle imported |
| 3 | `feat/responsive-pass` | responsive harness + fixes | — |
| 4 | `feat/dark-theme` | dark theme | Phase 3 harness (screenshots in both themes) |
| 5 | `feat/beneficiaries-web` | Beneficiaries pages + admin + §5.7 `server.ts` | API doc 41 §3 deployed; built on Phase 4 tokens |

Each phase is its own PR and its own push to `main`. Phase 5 must include §5.7. Without it, *View PDF* and renamed-post links don't work on the live site.

## Decisions (answered)

- **"Text" attachments:** the post's own text is enough. Attachments are images and PDFs only.
- **Extra post fields:** rating (1–5), country, programme.
- **CTA:** `/ar` for Arabic pages, `/en` for English pages (seeded in migration 005), same tab.
- **Detach:** editors and admins.

## Open questions

1. **Page naming:** nav **المستفيدون**, heading **آراء المستفيدين** / *What our beneficiaries say*. Is that OK?
2. **Gate page:** should its language cards also open the library, or keep linking to each language's external site?
3. **Dark theme default:** follow the device setting (recommended), or always start light?
4. **Responsive:** which pages and devices look wrong today? Screenshots will point Phase 3 at the right places first.
