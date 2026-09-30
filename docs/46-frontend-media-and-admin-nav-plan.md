# 46 — Frontend plan: image fallback, thumbnails everywhere, review fixes, admin sidebar redesign, and the licensing, contact and donate pages (`african_web`)

Status: plan, not started. Written 30 Sep 2026 against `africa_api` `main` = `cb65f3c` and `african_web` `main` = `6e73264` (PRs #4–#8 merged and deployed).

Companion: `45-backend-media-previews-plan.md` (the backend half, plus the production data fix). Section letters are shared between the two docs: A, B and E there; C, D and F here.

This doc covers:

| Track | What | Needs the backend? |
|---|---|---|
| **C** | Image fallback, thumbnails on every list, admin tools, fixes from the responsive review | C1 and C4: no. C2 and C3: yes — doc 45 §B deployed, or a local API running it |
| **D** | Admin sidebar redesign | No |
| **F** | Three new pages copied from ta3lom.sa: licensing, contact, donate — public pages and their admin screens | Yes — doc 45 §E |

**Why images are broken today:** production has dev-fixture rows whose image files don't exist on the server (doc 45 §1). Doc 45 §A fixes the data. This doc makes the site show a clean placeholder instead of a broken image whenever a file is missing, and adds thumbnails where there are none.

**Order:** C1 + C4 first. C2 + C3 after the backend PR. D is independent and can go first if the client is waiting on it. F after doc 45 §E.

### Backend contract as built (doc 45, `africa_api` branches `feat/media-previews` and `feat/pages-licensing-contact-donate`, 30 Sep)

Where this differs from what the rest of this doc assumed, this list wins.

- **Migrations are 009 and 010**, not 008 and 009 (008 is the site rename, PR #8). Imports: `scripts/darafrica-production-009.sql`, then `-010.sql`.
- **Assets:** every `PublicMediaAsset` (and the admin media rows) has `previewReady: boolean` — always true for images; for a PDF, true once a preview is uploaded. `/files/:publicId/thumb|card|full` then serves the preview as WebP. A PDF's preview is cached for an hour, not a year, because it can be replaced under the same URL.
- **`PUT /admin/media/:id/preview`** (editor): multipart `file`, PNG or JPEG, ≤ 5 MB, ≤ 50 MP. 409 `PREVIEW_NOT_PDF` on a non-PDF asset; 400 `VALIDATION_FAILED` on a non-image file; 413 over 5 MB. Returns the asset with `previewReady: true`.
- **`POST /admin/library/:id/refresh-cover`** (editor, 20/min): 200 with the updated item. 409 `COVER_NOT_REFRESHABLE` (`field: 'sourceUrl'`) for image items or items with no source; 502 `ARTWORK_UNAVAILABLE` when the provider can't be reached, cover unchanged.
- **`GET /admin/media/integrity`** (admin only — hide the badge for editors): `{ missingOriginals: [{ id, publicId, kind, originalName, usedBy: [{ entity, id, label }] }], missingVariants: [{ assetId, label }], checkedAt }`. Cached up to 10 minutes; any upload or delete refreshes it. Re-uploading the exact bytes of a missing asset rebuilds it in place (same `publicId`), so "Refresh cover" on a dead fixture cover can fix it without a new asset.
- **Licences:** public `GET /licences` → `{ data: PublicLicence[] }` (not paged); `GET /licences/primary` → one licence or 404. `PublicLicence` = `{ id, title, number, issuer, issuedOn, expiresOn, isPrimary, asset }` after locale collapse; dates `YYYY-MM-DD`. Admin `admin/licences`: kernel list/get/create/`PATCH /:id`/`PATCH /:id/publish`/`POST /reorder`/`DELETE /:id` (admin only, like every collection) plus `PATCH /:id/primary`. Errors: `PUBLISH_BLOCKED` (`field: 'assetId'`, also on create with `isPublished: true`), `PRIMARY_REQUIRED` (`field: 'isPrimary'`, un-marking or deleting the primary), `ALT_TEXT_REQUIRED` for an image document without Arabic alt text, 404 `field: 'assetId'` for an unknown document.
- **Downloads:** `/files/:publicId?download=1&name=<title>` — `download=1` forces a download for **any** kind (image licences too); `name` is the raw title, the API sanitises it (letters, digits, `-`, ≤ 80) and sends Arabic as `filename*`. Without `download=1` an image still shows inline, and a PDF still downloads by default.
- **Site settings (admin):** `GET`/`PUT /admin/settings` carry `location: { lat, lng, zoom, labelAr, labelEn, provider: 'osm' | 'google' } | null` (the `map_*` columns are not exposed separately), `donateNoteAr`, `donateNoteEn` (Markdown). Bounds: lat ±90, lng ±180, zoom 3–19 integer, labelAr 1–120, unknown keys rejected. Once a primary licence exists, `PUT` answers 409 `MANAGED_BY_LICENCE` (`field` = the changed one) if `licenceNo`, `authorityAr` or `authorityEn` **differs** from the stored value; sending them unchanged (the whole form) is fine. `licenceNo` max is 60.
- **`/home` `settings`:** `location` (collapsed to `{ lat, lng, zoom, label, provider }`) or null; `donateNote` as sanitised HTML or null. `licenceNo` / `authority` follow the primary licence.
- **Contact:** `POST /contact` accepts `messageType: 'enquiry' | 'complaint' | 'suggestion'` (default `enquiry`); the phone is cleaned server-side (Arabic-Indic digits → ASCII, only digits, `+` and spaces kept). Inbox rows carry `messageType` (null for donations); `GET /admin/submissions?type=complaint` lists only messages of that type (400 on an unknown type). The staff notification subject starts with «[شكوى]» / «[استفسار]» / «[اقتراح]».

---

## 0. Decisions (defaults marked; change before starting)

1. **Where PDF previews are rendered.** **Default: in the admin's browser.** When an editor uploads a PDF, pdf.js draws page 1 in their browser and uploads it as a PNG. The server only runs its existing sharp pipeline on that PNG.
   - Rendering on the server instead needs `pdfjs-dist` plus a native canvas package on Hostinger shared hosting, running inside the one pinned Node process. That adds memory, CPU and build risk for little gain. See doc 45 §B1 for the trade-off.
2. **Sidebar group behaviour.** **Default: several groups can be open at once, remembered per browser (current behaviour), with the active group opened automatically.** The alternative is an accordion (opening one group closes the others).
3. **Collapsed icon-only sidebar on desktop.** **Default: not in this round.** It's listed as an optional follow-up in §D.
4. **Where the licensing page lives.** **Default: `/:lang/governance/licensing`**, a new «التراخيص» entry in the Governance dropdown, the phone menu and the governance side nav (doc 45 decision 4).
5. **What the donate page shows.** **Default: ta3lom.sa's page head, plus darafrica's donation products and an admin-written "How to donate" note; no payment form** (doc 45 decision 5). ta3lom.sa's own `/donate` is only a heading and one line.
6. **Map provider.** **Default: OpenStreetMap**, admin-switchable to Google (doc 45 decision 6).
7. **"Exactly like ta3lom.sa" means the same layout, content blocks, order and behaviour, drawn with darafrica's design system** (teal/sand tokens, `components.css`, the `.ph` page head, both themes). It doesn't mean ta3lom's colours, fonts or components. Porting ta3lom's `ta-*` components or its Signal Forms and `httpResource` data layer would bring a second design system and a second data layer into `african_web`.

---

---

## C. Frontend — `african_web`

Branch `fix/media-fallback` from `main`, then `feat/thumbnails` stacked on it. Draft PRs.

### C1. `app-img`: never show a broken image

`shared/ui/img/img.component.ts`:

- **`failed` signal.** Add a `failed = signal(false)`, set from `(error)` on the `<img>`. When it's true, render the placeholder `<svg>` instead, with the same box so nothing shifts.
- **Hydration catch.** An `error` that fires before hydration (SSR HTML, image 404s early) is not replayed, because `error` doesn't bubble. So in `afterNextRender`, check `img.complete && img.naturalWidth === 0` and set `failed` too.
- **Retry on a new image.** Reset `failed` when `publicId` changes. The component is reused across list pages.
- **Placeholder by type.** A new optional input, `kind: 'generic' | 'video' | 'audio' | 'podcast' | 'pdf' | 'person' | 'logo'`, picks the placeholder's centre glyph over the existing Kufic squares. That gives an audio item without a cover a headphones mark, a PDF a document mark, and so on. Colours use `--tint` and `--tint-2`, so it works in both themes.
- **Specs:** a 404 shows the placeholder; an early error caught after render shows the placeholder; a new `publicId` retries.

The admin tables and the asset picker use the same component, so they're fixed by this too.

### C2. A thumbnail on every item

| Where | Today | After |
|---|---|---|
| Library videos (`media-card`) | cover | cover; placeholder `video` when there's no cover or it fails |
| Library audio + podcast (`audio-row`) | play button only | 56×56 cover thumbnail (`thumb` variant, `sizes="56px"`) with the play button over it; placeholder `audio`/`podcast`. Keep the 44px play target |
| Library images | cover | unchanged; now gets the fallback |
| Home library teaser, news, products, partners | cover/image/logo | unchanged; now gets the fallback (`logo` placeholder for partners) |
| Governance documents list (`.doc` rows) | icon | 48×64 portrait page preview when `asset.previewReady`, else the icon as now |
| Meeting attachments | image tiles | PDFs use the preview when ready, otherwise a `pdf` placeholder |
| Beneficiary PDF rows (`.bn-pdf`) | icon | preview when ready |
| Beneficiary cards | cover or initials | unchanged |

Update `api-types.public.ts` and `api-types.admin.ts` with `previewReady`. `check-contract.mjs` checks the key exists on a document's asset.

Layout rules for the new thumbnails:

- fixed `aspect-ratio`;
- `object-fit: cover` for photos, `contain` for PDF pages;
- `loading="lazy"`;
- no overflow at 360px.

For `.arow`, move to a 3-column grid (`56px 1fr auto`); at ≤380px the duration drops under the title.

### C3. Admin tools

- **PDF preview on upload** (decision 1).
  - In `asset-picker` and the media library upload, after a PDF uploads, lazy-load `pdfjs-dist` in its own chunk, only in the admin.
  - Render page 1 to a canvas 1200px wide, convert it to a PNG, and `PUT /admin/media/:id/preview`.
  - On failure, show a toast; the upload itself still counts.
  - CSP: add `worker-src 'self' blob:` to the admin's policy only if pdf.js needs it. Test it with the real SSR server, not `ng serve`.
  - Keep the pdf.js worker file under `public/` so it's `'self'`.
- **"Create missing previews" button** in the media library, admin only. It loops over PDFs with `previewReady = false`, one at a time, with progress ("7 / 24"). The 24 governance PDFs get their previews this way.
- **"Refresh cover" button** in the library editor. It calls doc 45 §B2's endpoint and is shown when the item has a `sourceUrl`.
- **Missing-file badge** in the media library, from doc 45 §B3's check: a red "file missing" chip, a filter "Missing files (n)", and the list of places each asset is used.

Budgets: admin styles in component stylesheets. `admin.css` stays under the 24 kB error budget, and pdf.js never enters the public bundle. Check this with `npm run build`'s stats.

### C4. Fixes from the responsive review (30 Sep)

1. **Hero video play icon is invisible at every width.** `.vid .play span>svg` sizes an svg placed directly in the span, but the icon now sits inside `<app-icon>`, so it renders 0px wide. Fix in `components.css`:
   `.vid .play app-icon{display:block;width:22px;height:22px}`.
   Check `.mcard .play-o` too: its icon currently fills the whole 54px circle. Make it 22px.
2. **The hero's video card has no poster**, just a dark box. Show `introPosterAsset` if site settings has one, else the YouTube `hqdefault` of the intro video.
   - The second option means loading an image from `i.ytimg.com`, which needs `img-src https://i.ytimg.com` in the CSP. **Or:** copy it into media on save, like library covers. Prefer the copy, so no third-party request happens before the visitor clicks.
3. **The gate page still says «البيت الأفريقي»** in its title and heading. If it comes from the database, it's a content edit in the admin. If it's hard-coded, rename it to «جمعية الدعوة والتعليم باللغات الأفريقية» per the rename PR.
4. **The footer shows the phone number 0561680733 twice.** Most likely two channels rows hold the same number, so fix the data first. Also de-duplicate by value in `footer.component.ts`.
5. **Hero top padding is doubled on phones.** `.hero` gets the global section padding (52px) and `.hero .wrap` adds 52px more, which leaves about 104px of empty space under the header. Zero the section padding on `.hero`.
6. **Footer links are 35px tall on phones.** Make them 40px (`footer a{padding:9px 0}` below 820px), matching the rest.

### C5. Verification

- `npm test`, `npm run build`, `check:contract` (local API seeded with a PDF with a preview and one without).
- `check:responsive` at all 10 sizes in both themes, with a new check that no `img` on the page has `naturalWidth === 0` after load.
- **A seeded broken asset:** a row whose file is deleted locally must render the placeholder, both SSR-first and client-navigated.
- **Screenshots** of every list above, before and after.

---

## D. Admin sidebar redesign — `african_web`

Branch `feat/admin-nav-redesign` from `main`, independent of B/C.

### D1. What's wrong now (from the 30 Sep screenshot and the code)

1. **A light scrollbar on a dark panel.** `.adm-side app-side-nav` scrolls with the page's light `color-scheme`, so Windows draws a white track with grey arrows. In RTL it sits on the left and eats about 15px, pushing content sideways.
2. **Group headers read as captions, not buttons.** `.sidenav-grp-btn` is 0.78rem, muted `#8fa3a0`, has no icon, and its chevron is 6px at the far edge. With five groups closed, it's a column of faint labels.
3. **Rows don't line up.** The active «نظرة عامة» pill is wider than the search box and runs past its edge, and group rows, items and the search box each use different inline padding.
4. **An open group doesn't look open.** Its items aren't indented or tied to the header, so «المستخدمون» and «إعدادات البريد» look like top-level items.
5. **The active style is a solid sand block** — the heaviest thing on the screen, heavier than the page title.
6. **Nothing hints that the list scrolls**, and the last item gets cut mid-row («إعدادات البريد» then half a row).

### D2. New design

```
┌──────────────────────────────┐
│ (A)  Admin                   │  header: avatar 36, name, role — unchanged
│      مدير                     │
├──────────────────────────────┤
│ 🔍 ابحث في القائمة…      ✕    │  search: clear button, 16px on touch
├──────────────────────────────┤ ┐
│ ▦  نظرة عامة                 │ │ top-level item
│                              │ │
│ ⌂  الصفحة الرئيسية       ⌄   │ │ group row: icon + label + chevron
│ 📚 المكتبة               ⌃   │ │ open group: tinted header
│  │  ▶ الصوتيات          12   │ │   items indented, 2px rail on the
│  ┃  ▶ المرئيات           4   │ │   inline-start side; active = sand rail
│  │  ▶ البودكاست          3   │ │   + tinted row + sand text
│  │  ▣ الصور              6   │ │
│ ⚖  الحوكمة               ⌄   │ │
│ ❤  المستفيدون                │ │
│ …                            │ │ scroll area: thin dark scrollbar,
├──────────────────────────────┤ ┘ fade at the top and bottom edges
│ ☾  المظهر: تلقائي             │  footer: pinned — unchanged content
│ ⇥  تسجيل الخروج               │
└──────────────────────────────┘
```

**Tokens.** The panel stays `--teal-900` in both themes (Phase 4 decision). New local variables live in `side-nav.component.css`:

- `--nav-fg: #E4ECEA` (text)
- `--nav-fg-2: #A9BAB7` (secondary text, counts; ≥4.5:1 on `--teal-900`)
- `--nav-hover: rgba(255,255,255,.06)`
- `--nav-open: rgba(255,255,255,.04)`
- `--nav-active-bg: rgba(186,168,126,.16)`
- `--nav-active-fg: var(--sand)`
- `--nav-rail: rgba(255,255,255,.12)`

**Rules:**

1. **One gutter.** The panel has 12px inline padding. Every row (search, group header, item, footer) is `width:100%` inside it: no negative margins, no `transform` on hover. That removes the admin's inherited `html[dir] .sidenav a:hover{transform:translateX(±3px)}`.
2. **Scrollbar.**
   - `.adm-side{color-scheme:dark}`;
   - on the scroller: `scrollbar-width:thin; scrollbar-color:rgba(255,255,255,.22) transparent; scrollbar-gutter:stable`, plus a `::-webkit-scrollbar` fallback 8px wide with a rounded thumb.
   - Top and bottom fade: a 16px `mask-image` gradient, applied only when the list can scroll that way. A tiny `scroll` listener toggles `data-scroll-top` / `data-scroll-bottom` attributes. Browser-only, in `afterNextRender`.
3. **Group rows** are real buttons: `min-height:44px`, a 20px group icon, label `.92rem` weight 600 in `--nav-fg`, and the chevron (8px, rotating) at inline-end.
   - Hover: `--nav-hover`.
   - An open group gets `--nav-open` behind its header and items as one block, `border-radius: var(--r)`.
   - `aria-expanded` and `aria-controls` point at the items list, which gets an `id`.
4. **Items:** `min-height:40px` on desktop and 44px on touch and below 1000px. 18px icon, label `.9rem`. Indented 14px with a 2px `--nav-rail` line on the inline-start side. The count badge is right-aligned in `--nav-fg-2`, tabular numbers.
5. **Active item:** `--nav-active-bg` + `--nav-active-fg` text + a 3px sand bar replacing the rail segment, plus `aria-current="page"` (RouterLinkActive's `ariaCurrentWhenActive`). The solid sand block goes.
   - Top-level «نظرة عامة» uses the same style, without the indent.
6. **Focus:** `:focus-visible{outline:2px solid var(--sand);outline-offset:-2px}` on every row (inset, so the scroller doesn't clip it).
7. **Search:**
   - A clear (✕) button once there's text.
   - While filtering, every group opens and matches are highlighted (`<mark>` styled sand, no background).
   - An empty state, «لا نتائج», if nothing matches.
   - `/` focuses the search on desktop when focus isn't in a text field.
   - Esc clears it (already done).
8. **Group icons.** Extend `buildAdminNav` so every group has an `icon` (a new `groupIcon` on the first entry, or a group map). Suggested icons:

   | Group | Icon |
   |---|---|
   | home | `home` |
   | library | `book` |
   | governance | `scale` |
   | other pages | `file` |
   | site | `globe` |
   | accounts | `users` |
   | operations | `settings` |

   Reuse existing `IconName`s. Add any missing ones to `icon.component.ts` as inline paths, the same way the others are drawn.
9. **Motion.** Group open/close animates height with `interpolate-size: allow-keywords` and a `grid-template-rows: 0fr → 1fr` fallback, 180ms. Turn it off under `prefers-reduced-motion`.
10. **Drawer (<1000px).** The same component and rules. The panel is `min(86vw,320px)`, as now. Picking an item closes the drawer (already the case).
11. **Public pages are unaffected.** The library and governance side navs keep their current look. All of the above is under `.sidenav-adm` or in the `collapsible` branch.

**Where the CSS goes.** `side-nav.component.css`, which Angular scopes to the component, plus the few shell rules in `admin.css` (`.adm-side{color-scheme:dark}`, the scroller). `admin.css` must stay under 16 kB (warning) and 24 kB (error).

**Optional follow-up (decision 3).** A desktop icon-only rail (72px) with a toggle in the panel header: tooltips on hover, groups as popovers. Not in this round.

### D3. Verification

- **Unit specs:**
  - group toggle, including the active group auto-opening once;
  - the filter opens all groups, shows the empty state, and ✕ clears it;
  - `aria-expanded`/`aria-controls`/`aria-current` are set.
- **`check:responsive --admin`:**
  - the existing covered-toggle hit-test at 1280;
  - new: every row's box sits inside the scroller's content box (±1px), which catches D1-3;
  - new: all nav text meets 4.5:1 on `--teal-900` (the contrast gate already runs).
- **Screenshots:**
  - Arabic and English;
  - 1280 (desktop column) and 390 (drawer);
  - light and dark app theme;
  - one with a group open and an item active, one mid-filter, one scrolled to the middle (fades visible).
- **Windows Chrome/Edge:** confirm the scrollbar is thin and dark (this is where the white one showed).

---

---

## F. New pages from ta3lom.sa — licensing, contact, donate (frontend)

**Source.** `D:\Freelance\ELAMS\repos\ta3lom-web` (Angular 22):

- `src/app/features/about/licensing/licensing.{html,ts,css,data.ts}`
- `src/app/features/contact/contact.{html,ts,css,data.ts}`
- `src/app/app.routes.ts` line 116 (donate)
- the admin screens `features/admin/licenses/*` and `features/admin/contact-channels/*`, including `location-card`

The live pages are https://ta3lom.sa/ar/about/licensing, /ar/contact and /ar/donate. Read the source before building. Port the markup structure, the order of blocks, the copy pattern and the accessibility details. Rebuild them with `african_web`'s own pieces (decision 7):

| ta3lom-web | african_web |
|---|---|
| `ta-page-head` | the `.ph` block with `.crumbs` |
| `ta-image` | `app-img` |
| `ta-dialog` | `app-dialog` |
| `i18n.pick(ar, en)` | the `dict()` strings |
| `httpResource` | `ApiService` |
| Signal Forms | the existing contact form's approach |

Branch: `feat/pages-licensing-contact-donate`, from `main` after `feat/thumbnails` (licence cards use its PDF previews). Draft PR.

### F1. Licensing page — `/:lang/governance/licensing`

Content comes from `GET /licences` (doc 45 §E2). The layout is ta3lom's, top to bottom:

1. **Page head:**
   - breadcrumbs «الرئيسية / الحوكمة / التراخيص»;
   - h1 «التراخيص» / "Licences";
   - lede «تراخيص الجمعية الرسمية ووثائقها، ورقم الترخيص المعتمد.» / "The association's official licences and their documents, and its registered licence number."
2. **The governance side nav** (as on the other governance pages), with the new «التراخيص» entry active. On ta3lom it's the About sub-nav chips; here it's the existing governance `app-side-nav`, which is already a chip row below 900px.
3. **The primary band** (`article.primary-band`, only when there's a published primary):
   - a small eyebrow «الترخيص الأساسي»;
   - the licence title as h2;
   - the **number as the headline**: `clamp(2rem, 6vw, 3.2rem)`, mono, `dir="ltr"`, accent colour, and a visually hidden «رقم الترخيص:» before it;
   - a `dl` row with «جهة الإصدار» / «تاريخ الإصدار» / «تاريخ الانتهاء»;
   - the primary button «عرض الوثيقة» on the inline-end side. It opens the lightbox for an image, or `/files/:id?inline=1` in a new tab for a PDF, with «(تفتح في نافذة جديدة)» in its accessible name.
   - Style: tinted surface (`--tint`), 1px border, `--r2` radius, flex-wrap so the button drops under the text on phones.
4. **«جميع التراخيص»** (h2), then a card grid: 1 column, 2 from 700px, 3 from 1000px. Use darafrica's breakpoints: 760 and 1000. Each card has:
   - a **4:3 thumbnail**:
     - an image licence shows the image, `object-fit: contain` on a light plate in both themes, like partner logos;
     - a PDF shows its first-page preview when `previewReady` (doc 45 §B1);
     - otherwise the PDF icon with a small «PDF» tag, as on ta3lom;
   - the title as h3, and an «أساسي» chip on the primary;
   - a `dl` with «الرقم» (mono, LTR), «جهة الإصدار» and «تاريخ الإصدار»;
   - actions «عرض» and «تحميل ↓», both at least 44px. **Download is a plain link** to `/files/:publicId?download=1&name=<licence title>`, which darafrica's API sends as an attachment for PDFs and images alike (the API sanitises the name). ta3lom needed a blob-fetch workaround only because its API served licence files inline; darafrica doesn't need one.
5. **States:** loading «…», error «تعذر تحميل التراخيص.», empty «لا توجد تراخيص منشورة بعد.»
6. **Dates:** `YYYY-MM-DD`, formatted at noon UTC (ta3lom's trick) so no time zone moves them a day. Use the existing `formatDate` with the locale.
7. **SEO:** title «التراخيص — …», description = the lede, canonical. Add the route to `server.ts` `STATIC_ROUTES` and to the sitemap.

Every place that shows the licence number links to this page: the footer and the contact page's aside.

### F2. Contact page — `/:lang/contact`

A real page replaces the home-page anchor (`/ar#contact`).

- **Nav:** the header's «تواصل معنا», the phone menu and the footer point at `/:lang/contact`.
- **Home page:** the home section stays as a short teaser that links to the page, or is removed. Default: keep the channels, drop the form from the home page, and add a «أرسل رسالة» button to `/contact`. That way there's one form to maintain.
- **Redirect:** `/:lang#contact` keeps working, because the home section and its id stay.

Layout, ta3lom's `.split`: the form on the start side, the aside on the end side; stacked on phones, the form first.

**1. Page head:** «تواصل معنا» and the lede «استفسار أو شكوى أو اقتراح — نقرأ كل رسالة ونرد عليها.»

**2. The form:**

- «* حقل مطلوب» above the fields.
- **Row 1:** الاسم \* and البريد الإلكتروني \* (email `dir="ltr"`, `autocomplete="email"`).
- **Row 2:** رقم الجوال (اختياري), with the hint «مثال: 05X XXX XXXX», plus نوع الرسالة as a select: استفسار / شكوى / اقتراح (`messageType`, doc 45 §E3).
  - Phone: `type="tel"`, `inputmode="tel"`, `dir="ltr"`, validated with the same pattern ta3lom uses.
- **Full width:** الرسالة \*, 6 rows, max 5000 (the API's limit, not ta3lom's 4000).
- **Keep darafrica's existing anti-spam fields:** the `website` honeypot (visually hidden, `tabindex="-1"`, `aria-hidden`) and `formRenderedAt`.
- **Errors per field:** `aria-invalid`, `aria-describedby`, an `aria-live` list, shown after the field is touched. A `role="alert"` banner shows server errors, including 429 («أرسلت رسائل كثيرة، حاول بعد قليل»).
- **Submit:** a «إرسال» button with a loading state, plus a visually hidden `role="status"` «جارٍ الإرسال…».
- **Success:** the form is replaced by «وصلتنا رسالتك» and a line of text, and focus moves to that heading.
- All inputs are 16px on touch screens (the Phase 3 rule), and the rows collapse to one column below 600px.

**3. The aside** (a tinted card):

- **Channels** as a `dl`: each channel's label with its icon as the `dt`, and the value as the `dd`. Phone, WhatsApp and email values are links (`tel:`, `https://wa.me/`, `mailto:`), at least 44px tall, with `overflow-wrap: anywhere` so long emails wrap at 320px. Latin values get `dir="ltr"`.
  - Address and working hours show as plain text.
  - Every non-social channel appears, in `sort_order`.
- **«رقم الترخيص»** as the last `dt`, with the number (mono, LTR) linking to `/:lang/governance/licensing`. Its accessible name is «رقم الترخيص 1234 — عرض التراخيص».
- **Social accounts:** a row of round icon buttons, 44px, `aria-label` set to the platform, opening in a new tab. Only channels with a URL show; this also hides the six empty channels flagged in 43a.
- **Map:**
  - Built from `settings.location`: OpenStreetMap `https://www.openstreetmap.org/export/embed.html?bbox=…&marker=lat,lng`, or Google `https://www.google.com/maps?q=lat,lng&z=zoom&output=embed`.
  - An `iframe` with `loading="lazy"`, a `title` naming the place, a 4:3 box and a radius.
  - Below it, «احصل على الاتجاهات» links to the provider's directions URL in a new tab and works without the iframe.
  - With no location set, show «موقعنا على الخريطة» as a placeholder, as ta3lom does.
  - **CSP:** add `https://www.openstreetmap.org` and `https://www.google.com` to `frame-src` in `server.ts`'s helmet config. The URL is built from numbers only; never render an admin-supplied URL.

**4. SEO:** title, description and canonical, plus `STATIC_ROUTES` and the sitemap.

### F3. Donate page — `/:lang/donate`

1. **Page head,** as on ta3lom: «تبرع الآن» / "Donate", lede «ادعم برامج الجمعية بتبرعك.» / "Support the association's programs with your donation."
2. **The donation products** (decision 5) from `/home`'s `products`, in the same card as the home page's Products section, with the image fallback from §C1.
   - A fixed price shows «100.00 ر.س»; a null price shows «مبلغ حر».
   - While `features.donations` is false there's **no** "donate" button on the cards. That's FR-D-05: hidden by configuration, not shipped as a mock.
3. **«طريقة التبرع» / "How to donate":** `settings.donateNote`, rendered HTML from the API, in `.prose`. Hidden when empty.
4. **A closing line** «لأي استفسار عن التبرع» linking to `/:lang/contact`.
5. **Empty case:** with no products and no note, the page is exactly ta3lom's — the page head only.
6. **Nav:**
   - A «تبرع» link in the footer and the phone menu.
   - In the header, a small sand «تبرع» button next to the theme and language buttons, in the same spot as ta3lom's «المتجر» button. Check at 1000px that the header still fits on one row with the Beneficiaries item (§C5); if it doesn't, keep it out of the header.
7. **SEO**, `STATIC_ROUTES` and the sitemap.

### F4. Admin screens

- **Licences** (new, group «الحوكمة», icon `shield`/`scale`). A kernel `collection-table` + `inline-editor`, like Beneficiaries:
  - Fields: العنوان عربي/إنجليزي, الرقم (LTR), جهة الإصدار عربي/إنجليزي, تاريخ الإصدار, تاريخ الانتهاء, الوثيقة (`asset-picker`, PDF or image), نشر.
  - A «اجعله الأساسي» action on each row. The primary row shows a chip, and its delete and un-primary actions are disabled with a tooltip.
  - Reorder with ↑/↓.
  - Error messages for `PRIMARY_REQUIRED`, `PUBLISH_BLOCKED` (`assetId`) and `MANAGED_BY_LICENCE` in `error-messages.ts` — plus, for §C3, `PREVIEW_NOT_PDF`, `COVER_NOT_REFRESHABLE` and `ARTWORK_UNAVAILABLE`.
  - A PDF picked here gets its preview generated on upload (§C3).
- **Site settings:**
  - A «الموقع على الخريطة» card: lat, lng, zoom, Arabic and English labels, and a provider radio (OSM / Google), with a live preview of the embed. It follows ta3lom's `location-card`, minus its geocoding if that needs an external key.
  - A «طريقة التبرع» markdown pair using the `md-split` editor.
  - `licence_no` and the authority fields read-only once a primary licence exists, with a link «تعديل من التراخيص». The form may keep sending them unchanged; the API refuses only a change (`MANAGED_BY_LICENCE`).
- **Contact messages inbox:** a type column (`messageType`), a type filter (`?type=`), and complaints marked with a chip.

All of it lives in component stylesheets. `admin.css` stays under budget, and inputs are 16px on touch screens.

### F5. Verification

- **Unit specs:**
  - licensing: the band renders only with a primary; image vs PDF actions; the download link carries `?name=`; empty and error states;
  - contact: validation messages, the honeypot and timing fields are sent, 429 handling, focus moves to the success heading, the licence link, the map URL built from numbers, and the placeholder without a location;
  - donate: no buttons while donations are off, the note hidden when empty, the page head only when everything is empty.
- **`check:contract`:** add `/licences` and the new `/home` keys.
- **`check:responsive`:** add the three routes in both languages, at all 10 sizes, in both themes. The contrast gate covers the band's number and labels (ta3lom had to darken its band labels for exactly this).
- **Side-by-side screenshots** of each page against ta3lom.sa at 390 and 1280, Arabic, to confirm the layout matches, plus darafrica in dark.
- **With the SSR server:** the map iframe loads with no CSP errors in the console.

---

## Branches and PRs

| Branch | Contents | Depends on |
|---|---|---|
| `fix/media-fallback` from `main` | C1, C4 | — |
| `feat/thumbnails` stacked on `fix/media-fallback` | C2, C3 | doc 45's `feat/media-previews` deployed, or the local API |
| `feat/admin-nav-redesign` from `main` | D | — |
| `feat/pages-licensing-contact-donate` from `main` after `feat/thumbnails` | F1–F4 | doc 45's `feat/pages-licensing-contact-donate` deployed (010 imported), or the local API |

**Every PR:** a draft; build and test on the latest Node and on Node 24 (Hostinger); a "Needs Lotfi" section; never pushed to `main`; never merged. No production writes from any session.

## Deploy order

1. `fix/media-fallback` — any time.
2. `feat/thumbnails` — after the API with doc 45 §B is deployed and the 009 import is done.
3. `feat/admin-nav-redesign` — whenever it's ready.
4. `feat/pages-licensing-contact-donate` — after the API with doc 45 §E is deployed and the 010 import is done. Then Lotfi, in the admin: attach the licence document and publish it, set the map location, write the donate note, and check the channels.
5. After deploying `feat/thumbnails`, Lotfi runs "Create missing previews" once in the admin media library.
