# 53 — Performance pass, October 2026 (web + API)

Repos:
- `african_web`: branch `claude/dreamy-lamport-halpvg`
- `african_api`: same branch name, [PR #40](https://github.com/lotfi029/african_api/pull/40)

This replaces the 12 Oct review notes (`claude/performance-review-2026-10.md`, outside this repo). It covers three things:
- which items of that review were already fixed in the code;
- what this pass changed, with numbers;
- what is left to do on the server.

> **Correction (13 Oct, after both PRs merged).** The first version of this doc assumed Hostinger
> shared hosting with LiteSpeed in front, the domain darafrica.org, and the SSR server calling
> `https://api.africadawah.org` over the internet. Production is none of those. It is the Docker
> stack on the Hostinger **VPS** described in `african_api/deploy/vps/README.md`:
> - the shared **Caddy** in front already compresses (`encode zstd gzip`, `deploy/vps/edge/africa.caddy`);
> - the site is **africadawah.org**; `api.africadawah.org` is retired;
> - the web container reaches the API on the private network (`API_ORIGIN: http://africa-api:3000`);
> - container memory caps already exist (MySQL 1 GB, API 512 MB, web 384 MB, on an 8 GB machine);
> - deploys are `.github/workflows/vps-deploy.yml` → `deploy.sh web|api <sha>`, which waits for the
>   container's health check and rolls back on failure.
>
> §1.1, §1.3, §2, §3.1 and §5 are corrected below. The code changes themselves are unaffected.

Ground rules (unchanged): draft PRs only, one commit per item, never merge.

**Line endings:** both repos store LF (`git ls-files --eol`), not CRLF, so these commits are LF to match.

---

## 1. Numbers

### 1.1 Local, before → after (sandbox)

How these were measured:
- Local production build, served by `node dist/african-web/server/server.mjs` with `API_ORIGIN` pointing at a local API and MariaDB (all migrations plus the dev fixtures).
- Lighthouse 12, mobile, CPU ×4, 3 runs per page, median.
- "Before" is the build of `ff04c76` (main), measured against the same API and data.

| Page | Score | TTFB (ms) | LCP (ms) | CLS | TBT (ms) | JS transferred (kB) |
|---|---|---|---|---|---|---|
| `/ar` | 52 → **80** | 68 → **4** | 5875 → **3029** | 0.000 → 0.000 | 570 → 422 | 528.5 → **264.5** |
| `/en` | 49 → **83** | 142 → **3** | 6452 → **2776** | 0.000 → 0.000 | 614 → 432 | 528.5 → **264.5** |
| `/ar/governance/policies` | 64 → **87** | 76 → **2** | 5498 → **2866** | 0.022 → 0.022 | 232 → 265 | 565.0 → **243.2** |
| `/ar/library/audios` | 61 → **82** | 88 → **3** | 5684 → **2871** | 0.042 → 0.042 | 295 → 428 | 557.6 → **243.2** |

How to read it:
- **JS transferred halves** because the local server sent no compression at all (1.6). **Production already had compression** (Caddy, `encode zstd gzip`), so this column, and most of the LCP gain that came with it, will not move on africadawah.org. Expect the live gains to come from the SSR cache, the font and hero-image preloads, the header listeners and the deferred home sections, and to be well below these local numbers.
- **TTFB** is the SSR page cache (1.7). Lighthouse runs 2 and 3 are cache hits. A miss costs what it did before: a warm local render is about 50 ms. In production the SSR's API calls already stay on the VPS's private network, so a hit saves the render and those calls, not an internet round trip.
- **TBT is noise in this sandbox.** Two "after" runs gave 611/288/351/371 and 422/432/265/428 ms. Read it as unchanged. Deferring the home sections (1.1) moves their hydration to idle, which is still inside Lighthouse's window.
- **CLS is unchanged.** The desktop `/ar` first load shifts the header nav and the language bar by 0.17 at about 450 ms, identical before and after. That is pre-existing and out of scope here (§6).

### 1.2 Bundle (`npm run build`)

| | Before (`ff04c76`) | After |
|---|---|---|
| Initial total (raw / transfer) | 507.94 kB / 135.14 kB | 515.48 kB / 137.85 kB |
| `main` | 189.33 kB | 192.46 kB |

What changed:
- **+7.5 kB raw initial.** About 6 kB is Angular's router preloader, the new interceptors and the header effect (items 1.2–1.8); about 1.7 kB is the `@defer` runtime (1.1).
- The new 23.5 kB initial chunk is existing HttpClient code that the bundler moved out of the large shared chunk, which shrank by 20 kB.
- The 500 kB initial-budget warning **was already firing before this pass** (507.94 kB).

### 1.3 Production: run before and after deploy

The live site cannot be reached from the sandbox. Run these yourself from a terminal and fill in the table. The "before" column can no longer be measured live (the web change is deployed); use the local "before" in §1.1 for reference, or deploy `ff04c76`'s image tag by hand on the VPS for a true baseline.

```bash
# Lighthouse (Node 22+). Three runs per page; use the median.
for p in /ar /en /ar/governance/policies /ar/library/audios; do
  for i in 1 2 3; do
    npx lighthouse@12 "https://africadawah.org$p" --only-categories=performance \
      --form-factor=mobile --throttling.cpuSlowdownMultiplier=4 \
      --output=json --output-path="lh$(echo $p | tr / _)-$i.json" --quiet
  done
done

# Compression (br from the Node server, or zstd/gzip from Caddy) and the HTML cache header
curl -sI -H 'Accept-Encoding: br, zstd, gzip' https://africadawah.org/ar | grep -iE 'content-encoding|cache-control|x-ssr-cache'
# Does Caddy keep our cache headers on a hashed file? (take any main-*.js name from the page source)
curl -sI https://africadawah.org/main-XXXXXXXX.js | grep -iE 'content-encoding|cache-control'
# SSR cache: the second request should say hit
curl -sI https://africadawah.org/en | grep -i x-ssr-cache; curl -sI https://africadawah.org/en | grep -i x-ssr-cache
```

| Page | Before: score / TTFB / LCP / CLS / TBT / JS kB | After |
|---|---|---|
| `/ar` | | |
| `/en` | | |
| `/ar/governance/policies` | | |
| `/ar/library/audios` | | |

---

## 2. The 12 Oct API review: already fixed

| # | Review item | Where it is fixed in `african_api` main (`a856d25`) |
|---|---|---|
| 1 | sharp in the upload request | `src/media/image-pipeline.ts:7-8` sets `sharp.concurrency(1)` and `sharp.cache(false)`. `MAX_INPUT_PIXELS = 24_000_000` (:52). AVIF is stored as WebP (:139). One job at a time, with at most 3 pending, in `src/media/image-queue.ts`. |
| 2 | No heap cap | Not a code item. The containers are capped (API 512 MB, web 384 MB); the Node heap cap inside the API container is still to do (§5). |
| 3 | No process handlers / shutdown hooks | `src/common/process-handlers.ts`; `main.ts:20,32,119` (`enableShutdownHooks`). |
| 4 | DB pool untuned | `src/database/pool-options.ts` (`DB_POOL_SIZE` 8, keep-alive, idle timeout, queue limit). The remote-host concern does not apply: MySQL is the `db` container on the VPS's private network. |
| 5 | Admin thumbnails: session plus queries per hit | `@LazySession()` on `/files`; asset lookups memoised (`MediaService.findForServing`). |
| 6 | `stream.pipe(res)` leaks | `files.controller.ts:247` uses `pipeline()`. |
| 7 | Cache purge too wide / no single-flight | Tag purge across both caches; in-flight dedupe in `cache.interceptor.ts:66,125-145`. |
| 8 | Overview: 13 sequential COUNTs | `Promise.all` plus a single `UNION ALL` (`overview.controller.ts:41,72-85`). |
| 9 | Reorder: one UPDATE per item | Fixed in the CRUD kernel. Two hand-written endpoints remained, fixed in this pass (2.1). |
| 10 | List queries return full entities | Admin lists use `listOmit`; public lists, see 2.2. |
| 11 | multer 20 MB | Already 5 MB for images and 10 MB for PDFs (`media.service.ts:68-69`). |
| 12 | LiteSpeed cold starts | Does not apply: the containers don't idle-stop on the VPS. Uptime pings stay useful for outage alerts (§5). |
| 13 | `/health/ready` no timeout | 2 s `withTimeout` (`health.service.ts:13,26,50`). |

---

## 3. What this pass changed

### 3.1 Web (`african_web`)

| Item | Commit | Change | If reverted |
|---|---|---|---|
| 1.6 | `6d12005` | Adds `compression()` after the `/api`, `/files` and `/health` proxies. Sets `immutable` on hashed files, `max-age=1d` on unhashed public assets, and `private, no-cache` on SSR HTML (was `no-store`), which makes pages eligible for the back/forward cache. | The old headers come back. Nothing breaks. In production Caddy already compressed, so `compression()` mainly changes HTML/JS from Caddy's zstd/gzip to Node's br; Caddy passes an already-encoded response through. |
| 1.7 | `1e6fb44` | 60 s in-memory SSR page cache (`src/ssr-cache.ts`), detailed in §3.3. | Every view renders again. Nothing breaks. |
| 1.7 | `467f2c6` | Never caches a degraded render: an SSR API call got no answer or a 5xx. | **Revert together with `1e6fb44`, or alone only if `1e6fb44` is also gone.** Otherwise a brief API outage is cached for 60 s. |
| 1.8 | `db7104c` | 5 s timeout on server-side API calls. On timeout the page renders its empty state instead of hanging. | A hung API hangs the render again. Nothing else breaks. |
| 1.3 | `8e1a6c4` | `/en` preloads the Latin font instead of two Arabic ones. | `/en` preloads the Arabic fonts again. |
| 1.2 | `fa8c735` | Hero video cover: width and height, plus a server-only `<link rel=preload imagesrcset>`. | The LCP image starts later. Nothing breaks. |
| 1.5 | `76decf2` | Header: the document click and Escape listeners exist only while a menu is open. | Change detection runs on every click and keypress again. |
| 1.4 | `6a06ce2` | Opt-in idle preloading of library, governance, partners, beneficiaries, news and donate. Skipped on Save-Data or 2G. | The first click into a section waits for its chunk. |
| 1.1 | `d783437` | The nine home sections below the fold become `@defer` blocks, detailed in §3.4. | The home page hydrates everything up front again. |

Checked and left unchanged:
- **Keep-alive (1.8):** the proxies (`httpxy`) already use keep-alive agents by default, and `withFetch()` uses undici's connection pool.
- **`components.css` split and the partners belt copies:** out of scope, as agreed.

### 3.2 API (`african_api`, PR #40)

| Item | Commit | Change |
|---|---|---|
| 2.1 | `b2a2bcc` | `batchSortUpdate()` (`src/common/crud/batch-sort-update.ts`) writes one `UPDATE … CASE` per 500 rows. The kernel reorder, `partners/home-order` and `beneficiaries/:postId/attachments/reorder` all use it; the attachments one also adds `post_id = ?` to the WHERE. |
| 2.2 | `4444787` | `library_items.search_text` is set to `select: false`. It is an internal FULLTEXT copy that no response carries. |

Findings that needed no change:
- **2.2, other lists:** news lists emit `bodyAr`/`bodyEn`, beneficiary cards derive their excerpts from the body, and home partners derive `hasBody` from it. Trimming any of them would change the output. Snapshot checks against local MariaDB show all 10 routes compared byte-identical before and after 2.2.
- **2.3, CORS preflight:** the admin calls `/api/v1/admin` on its own origin, through `server.ts`'s proxy, so there are no `OPTIONS` requests and `maxAge` would do nothing.
- **2.4, response-cache coverage:** every public anonymous GET carries `@CacheTags`: home, news (list, slugs, detail), beneficiaries (same three), library (`:type`, `items/:slug`), governance (8 routes), partners (list, slugs, detail), languages, licences, and redirects/resolve. Only `/files` (served by its own memo and headers) and `/health` are excluded, on purpose.

### 3.3 SSR page cache rules (1.7)

- **Key:** `GET` + path + query.
  - **TTL** 60 s, the same window as the API cache and `ApiService`'s browser memo. An admin edit therefore shows within about the same time as before.
  - **Limits:** 200 entries or 20 MB, whichever comes first; least recently used is dropped first.
- **Never cached:**
  - anything that isn't GET;
  - `/admin` and `/admin/*`;
  - any URL with `?preview=`;
  - any status other than 200;
  - any response with `Set-Cookie`;
  - any render whose API call got status 0 (including the 5 s timeout) or a 5xx (`x-ssr-degraded`, an internal header stripped before sending).
- **Nonce:** the page is stored *before* the CSP nonce is applied, so every response, hit or miss, gets its own nonce, matching its own CSP header (checked).
- **Single-flight:** concurrent misses for one URL share a single render.
- **Header:** `X-SSR-Cache: hit|miss` on cacheable URLs. It is harmless; drop it if unwanted.
- **Scope:** per process, in memory only. A deploy or restart empties it. There is no purge endpoint; 60 s was judged acceptable.

### 3.4 Home `@defer` notes (1.1)

- **Hydration trigger:** `hydrate on idle`, not `hydrate on viewport` as the plan said. `RevealOnScrollDirective` only animates a block it finds below the fold when it starts, so viewport hydration silently dropped the fade-ins. Checked: 10 reveal targets armed and revealed, the same as before.
- **Anchors:** every section `id` now sits on a `.defer-anchor` wrapper outside its block. That covers the header's `#about` and the admin "view on site" links: `#stats`, `#products`, `#features`, `#contact`.
- **Client-side jumps:** after a client-side jump to `#about`, `HomeComponent` scrolls once more after the last placeholder is gone (5 s budget, cancelled by any wheel, touch or key). `scroll-margin-top` keeps the target below the sticky header. Checked from `/:lang/governance/policies`, desktop nav and phone menu, `ar` and `en`: the heading lands 16 px below the header each time.
- **Placeholder heights:** measured from the real sections at 1440 and 400 px (`.defer-ph--*` in `components.css`). Re-measure them if a section's layout changes a lot. Client-side navigation to home measured CLS 0.000.
- **W7 (partners spotlight):** its timer starts in `afterNextRender`, which happens only once the partners block renders. That is intended; don't "fix" it.

---

## 4. Corrections to the design plan (`darafrica-design-implementation-plan.md`)

- **Spotlight migration:** `017` and `018` are already taken (`017_media_created.sql`, `018_org_chart.sql`), so it shipped as **`019_partners_spotlight.sql`** (lotfi029/african_api#43).
- **API contract check:** the script is `npm run openapi:check`. There is no `check:contract` in the API.
- **§5.5 governance file links:** not a bug. `governance.component.ts:500-509` has used `/files/:id?inline=1` and `/files/:id` since PR #36.
- **Order:** merge this pass before starting W4–W7. They touch `home.component.ts`, `hero.component.ts`, `header.component.ts`, the section components and `components.css`, so branch them from `main` after it.

---

## 5. Ops checklist (on the VPS, no code)

From `african_api/deploy/vps/README.md`; run in `/srv/africa/africa-deploy`.

- [ ] **API heap cap** (README §4.5). Add `NODE_OPTIONS=--max-old-space-size=320` to `api.env`, run `docker compose up -d api`, then check `GET https://africadawah.org/health`: `memory.heapLimitMb` should be about 320. The container cap (512 MB) is already set.
- [ ] **Web heap cap (optional).** The web container is capped at 384 MB with no heap cap of its own. The SSR page cache adds at most 20 MB. If you want the same safety margin, set `NODE_OPTIONS=--max-old-space-size=256` on the `web` service in `docker-compose.yml`.
- [ ] **Uptime pings** (README §4.6). Every 5 minutes on `https://africadawah.org/health` (the API, through the web proxy) and `https://africadawah.org/ar` (the SSR server), alerting by email. For outages only; there are no cold starts on the VPS.
- [ ] **Production indexes.** Run the `information_schema.STATISTICS` query from `darafrica-implementation-plan-detailed.md` §5.8 against the `db` container, e.g. `docker compose exec db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'`. Re-create any missing index as a new file in `migrations/`, shipped in the API image that needs it and applied with `./deploy.sh migrate <sha12>` (README §3), **before** any code that depends on it.
- Nothing to do for the database host or `API_ORIGIN`: both are set in `docker-compose.yml` (`db` and `http://africa-api:3000`, on the private `backend` network).

---

## 6. Seen in passing, not changed

- **Header CLS:** on a desktop `/ar` first load, the header nav and the language bar shift by about 0.17 at about 450 ms (Chromium, 1440 px). The value is identical on `main`. It is probably a font swap or the language bar settling. Worth a separate look.
- **Bundle budget:** the initial bundle is over its 500 kB warning budget, as it already was on `main`.
