import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { isMainThread } from 'node:worker_threads';
import { environment } from './environments/environment';
import { MEMBER_PAGE_OF } from './app/core/member';
import { LEGACY_REDIRECTS, UNCONFIRMED_LEGACY_KEYS } from './redirect-map';
import { type CachedPage, SsrPageCache, ssrCacheKey } from './ssr-cache';
import { SSR_DEGRADED_HEADER } from './app/core/ssr-degraded';
import { pinSsrRequestToLoopback } from './ssr-loopback';
import { isSafeRedirectTarget } from './redirect-target';
import { storeHref } from './app/core/store-link';

const browserDistFolder = join(import.meta.dirname, '../browser');
// The backend both proxies below forward to. A build-time constant from
// src/environments/environment.ts rather than an env var: it has to agree
// with what proxy.conf.mjs sends the dev server’s requests to and with
// what scripts/check-contract.mjs asserts against, and one replaced file
// is easier to keep honest than the same hostname typed into three
// separate deploy scripts.
//
// `API_ORIGIN` in the process env overrides it for local testing only
// (docs/44 §2.4): a local SSR build otherwise always proxies to
// production. Production never sets it, so its behaviour is unchanged.
// `||`, not `??`, for the same reason as scripts/check-contract.mjs: an
// empty string is never a meaningful origin.
const API_ORIGIN = process.env['API_ORIGIN'] || environment.apiUrl;
// C6 (closing pass, 2026-09-19): a staging box built with the production
// siteOrigin baked in (environment.production.ts is a build-time constant, not an
// env var — see that file) would otherwise publish production canonicals,
// hreflang alternates and a real sitemap to any crawler that finds it
// before the domain answer and the association's content are in
// (../../docs/36-closing-and-deploy-prompt.md, this repo has no docs/ of
// its own — see the README). Gated on this flag alone, never inferred
// from the hostname: the hostname is exactly what changes at cutover.
const SITE_STAGING = process.env['SITE_STAGING'] === '1';
// Read once, at module scope, so both the `app.listen()` call at the
// bottom of this file and the SSR handler's self-referential host
// override below (plan B4) agree on the same value — and so it matches
// `SSR_PORT` in app.config.server.ts, which needs it to keep the HTTP
// transfer-cache's keys matching between server and client (see that
// file for why).
const PORT = Number(process.env['PORT']) || 4000;

// Whether this process is the real standalone Node server, rather than
// this module loaded into the dev server by its Vite SSR middleware.
//
// Two conditions, because neither one alone is enough. The environment
// flag is the build-time half: only a production build emits a
// dist/.../server.mjs to run standalone in the first place, and reading
// that from the same replaced file as everything else keeps one answer to
// "which build is this".
//
// It matters because PORT above is a number nothing is listening on under
// the dev server: the dev server owns the port (4200 by default) and *it*
// is what proxies /api (proxy.conf.mjs). The self-referential Host
// override further down (plan B4) is gated on this — see the comment
// there.
//
// The `isMainModule` half is what keeps `ng build` out: the builder
// imports the production server bundle it has just emitted, in its own
// process, to extract routes and prerender. On the environment flag
// alone that import bound a real port mid-build — the stray
// "Node Express server listening on http://localhost:4000" line in the
// Hostinger build log — leaving an open handle in the builder's process
// so `ng build` never exits on its own and the deploy runner waits on a
// command that has already done all its work.
//
// But `isMainModule` alone is too strict for the deploy target: Hostinger's
// LiteSpeed runner (lsnode) does not run `node .../server/server.mjs` — it
// loads the startup file from its own wrapper script, so argv[1] is the
// wrapper, `isMainModule` is false, nothing ever listens, and every request
// gets LiteSpeed's 503 "server is temporarily busy" with an empty runtime
// log. So the builder is excluded by how it loads the bundle instead: it
// imports it inside a piscina worker thread (argv[1] there is
// node_modules/piscina/dist/worker.js), which no production runner does.
const IS_STANDALONE_SERVER = environment.production && (isMainModule(import.meta.url) || isMainThread);

const app = express();
// Review W1: only X-Forwarded-For. Trusting X-Forwarded-Host/-Proto/-Port
// (as this did for Hostinger's LiteSpeed) made @angular/ssr build the
// render URL from them ahead of the Host header — so behind Caddy, which
// sends X-Forwarded-Host and -Proto by default, the loopback Host rewrite
// in the SSR handler below did nothing and every SSR API call went out to
// https://africadawah.org and back in. The standalone server drops those
// headers before rendering (pinSsrRequestToLoopback); nothing rendered
// needs the public origin, which is environment.siteOrigin. Listing
// X-Forwarded-For keeps Angular from logging a warning for it on every
// request.
const angularApp = new AngularNodeAppEngine({
  trustProxyHeaders: ['x-forwarded-for'],
});

// Behind Nginx/any TLS-terminating reverse proxy in production: without
// this, req.protocol is always 'http' and req.ip is the proxy's own
// address rather than the visitor's. A number (hop count), not `true` —
// trusting every hop blindly would let a client spoof X-Forwarded-For by
// prepending to it. Nothing in this file currently branches on
// req.protocol/req.secure/req.ip, so this is latent hardening rather than
// a fix for an active bug — but it's the correct posture for the deploy
// target and cheap to have in place before something does depend on it.
app.set('trust proxy', Number(process.env['TRUST_PROXY_HOPS'] ?? 1));

// C6: belt and braces, deliberately redundant with the /robots.txt and
// /sitemap.xml handling further down — robots.txt is a request a crawler
// can choose to ignore, this header is a standing instruction attached to
// every single response, including the static assets and the SSR-rendered
// pages robots.txt itself can't cover per-page. Mounted here, before the
// `.html` gate and the static-asset middleware below, so it applies
// uniformly to every response this process serves, not just the ones the
// SSR handler produces.
if (SITE_STAGING) {
  app.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
}

// The build-time placeholder src/index.html's <app-root ngCspNonce="…">
// carries — replaced with the real per-request value further down, once
// the rendered HTML text is in hand (plan W1-2b).
const CSP_NONCE_PLACEHOLDER = '__CSP_NONCE__';

// Perf pass 1.7: rendered public pages, 60s per URL — see src/ssr-cache.ts.
const ssrCache = new SsrPageCache();

// The two font preloads in src/index.html exist for the public site's
// above-the-fold Arabic hero heading/body text, which the SSR render pays
// off within the page's first paint. `/admin/**` is RenderMode.Client
// (app.routes.server.ts) and never renders that Arabic hero content at
// all, so every admin page load preloads two font files the browser then
// never uses in time — Chrome surfaces this as a "preloaded but not used"
// console warning on every single admin route, forever, for a resource
// hint that only ever paid off on the public site. `index.html` is one
// shared shell for both route trees, so stripping the tag is done here,
// per response, rather than maintaining two build outputs. `[^>]*` on
// both sides rather than an exact string match: Angular's build
// normalizes `crossorigin` to `crossorigin=""`, which differs from the
// raw attribute in the source file, and matching by `href` avoids caring
// about that or any future attribute-order change.
const FONT_PRELOAD_RE = /<link[^>]*rel="preload"[^>]*href="\/fonts\/ibm-plex-sans-arabic-(?:400|600)-arabic\.woff2"[^>]*>/g;

// Perf pass 1.3: the same two preloads are also wrong for `/en`. Its text
// is set in IBM Plex Sans (`--fe`, base.css), one variable Latin file for
// every weight, so an English first visit preloaded two Arabic files it
// never uses and discovered the one it needs only once the CSS arrived.
// The first Arabic preload is swapped for the Latin one (same position in
// <head>) and the second dropped. fonts.css gives every face a
// unicode-range and font-display: swap, so the Arabic faces still load on
// demand — but only if an Arabic glyph actually appears (the brand name
// does, so /en usually still fetches one Arabic face, just not ahead of
// the text the visitor reads).
const LATIN_FONT_PRELOAD = '<link rel="preload" href="/fonts/ibm-plex-sans-latin-var.woff2" as="font" type="font/woff2" crossorigin>';
function preloadLatinFont(html: string): string {
  let first = true;
  return html.replace(FONT_PRELOAD_RE, () => {
    if (!first) return '';
    first = false;
    return LATIN_FONT_PRELOAD;
  });
}

// One random nonce per request, generated before helmet needs it (its CSP
// directive functions below read it back off `res.locals`) and reused
// again in the SSR handler to patch the placeholder into the real value —
// generating it once here, rather than in both places separately, is what
// keeps the header and the HTML in agreement.
app.use((req, res, next) => {
  res.locals['cspNonce'] = randomBytes(16).toString('base64');
  next();
});

/**
 * Proxy `/api` and `/files` straight through to the backend, ahead of
 * everything else. Two independent reasons this has to live here, not just
 * in `proxy.conf.mjs` (which only wires into `ng serve`):
 *
 * 1. A real browser hitting this Node process directly (no separate Nginx
 *    in front) needs `/api/v1/...` to actually reach the backend.
 * 2. More subtly: `ApiService` uses one relative URL (`/api/v1/...`) for
 *    both server- and client-side HttpClient calls, deliberately, so
 *    Angular's HTTP transfer-state cache matches and the browser doesn't
 *    redundantly re-fetch on hydration. That means the SSR process's own
 *    HttpClient calls resolve back to *this server's own host:port* — a
 *    real network round-trip back into itself. Without this proxy, that
 *    self-referential request matches no route, falls through to the SSR
 *    catch-all, and gets rendered as an Angular page instead of returning
 *    JSON; the resolver's HttpClient call never resolves, the router keeps
 *    retrying, and the process eventually OOMs. Node's single-threaded
 *    event loop handles the self-referential round-trip fine (nothing here
 *    blocks waiting on itself synchronously) as long as `/api` actually
 *    goes somewhere real, which this middleware is what provides.
 */
// `app.use('/api', ...)` strips the `/api` prefix from what the middleware
// sees (Express's normal sub-app mounting behaviour) — pathRewrite adds it
// back on before forwarding, or the backend sees `/v1/home` and 404s.
// docs/42 §5.7(1): both proxies are mounted *above* helmet, not after it.
// Every response through them is the API's — JSON or a file, never this
// server's HTML — and the API sets its own security headers. Mounted after
// helmet, each proxied response also picked up this server's CSP
// (`object-src 'none'` among it), so a PDF the API deliberately serves with
// `?inline=1` and *no* CSP arrived with ours and wouldn't open in the
// browser's viewer. The middlewares above this point (trust proxy, the
// staging noindex header, the per-request nonce) still run first, as before.
app.use('/api', createProxyMiddleware({ target: API_ORIGIN, changeOrigin: true, pathRewrite: { '^/': '/api/' } }));
app.use('/files', createProxyMiddleware({ target: API_ORIGIN, changeOrigin: true, pathRewrite: { '^/': '/files/' } }));
// AFRICA-FIX H5: exactly `GET /health` (the API's commit and last migration,
// for the admin footer) — not /health/ready, and nothing else under /health.
// `app.get` does not strip the path the way `app.use` does, so no rewrite.
app.get('/health', createProxyMiddleware({ target: API_ORIGIN, changeOrigin: true }));

// Perf pass 1.6: gzip/brotli for what this process serves itself (the SSR
// HTML and the static bundle). Mounted after the three proxies on
// purpose: those never call next(), so API JSON and /files streams pass
// through untouched — the API negotiates its own encoding, and a PDF
// served with `?inline=1` is not worth recompressing. If LiteSpeed in
// front already compresses, it passes an encoded response through as is,
// so this costs nothing there.
app.use(compression());

/**
 * CSP (plan W1-2a/W1-2b — FR-L-16 / architecture §8). The application-level
 * defence (iframes built from `LibraryItem.embedUrl` /
 * `SiteSettings.introEmbedUrl` only, never `sourceUrl`) was, until W1-2a,
 * the *only* defence — one bad `embed_url` row could frame anything.
 * `frame-src` locks that down to D-12's three providers.
 *
 * `useDefaults: false` means helmet emits *only* the directives listed
 * below — none of its own presets get merged in. That does **not** mean an
 * unlisted directive is unrestricted, though: per the CSP spec, every fetch
 * directive (script-src, style-src, font-src, …) that isn't explicitly set
 * falls back to `default-src`, which is `'self'` here.
 *
 * `script-src`/`style-src` use a per-request nonce (the middleware above
 * generates it; helmet's directive functions read it back off
 * `res.locals`) rather than `'unsafe-inline'`. Nothing in this app has its
 * own component styles (no component anywhere sets `styles`/`styleUrls`/
 * `styleUrl` — every rule comes from the one global stylesheet link), so
 * the only inline content either directive ever needs to cover is: the
 * critical-CSS `<style>` block Angular's build (Beasties) extracts during
 * SSR, and the inline bootstrap script
 * `provideClientHydration(withEventReplay())` (`app.config.ts`) emits.
 * Both read their nonce from the `ngCspNonce` attribute on `<app-root>`
 * automatically — Angular's own documented mechanism, requiring no
 * `CSP_NONCE` DI provider anywhere in this app — which is why
 * `src/index.html` carries `CSP_NONCE_PLACEHOLDER` there for the SSR
 * handler below to replace with this same per-request value.
 */
app.use(
  helmet({
    // docs/42 §3: helmet 8 defaults to `Referrer-Policy: no-referrer`, and
    // YouTube's embed refuses to play without a referrer (Error 153) — the
    // console noise from its base.js was never the failure. This is the
    // browsers' own default policy: the origin only, never the path, on a
    // cross-origin request, and nothing at all on an https→http downgrade.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        // Doc 46 F2: plus the contact page's map, OpenStreetMap or Google. The
        // map URL is built from numbers only (core/map-embed.ts).
        'frame-src': ['https://www.youtube-nocookie.com', 'https://w.soundcloud.com', 'https://open.spotify.com', 'https://www.openstreetmap.org', 'https://www.google.com'],
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        'script-src': ["'self'", (_req, res) => `'nonce-${(res as express.Response).locals['cspNonce']}'`],
        'style-src': ["'self'", (_req, res) => `'nonce-${(res as express.Response).locals['cspNonce']}'`],
        'font-src': ["'self'"],
      },
    },
  }),
);


// LEGACY_REDIRECTS and UNCONFIRMED_LEGACY_KEYS moved to redirect-map.ts
// (plan W3, doc 31 §10.5) — pure data, no side effects, so the prototype-
// key-safety spec can import it directly without triggering this file's
// app.listen() / warmRedirectCache() on load.

/**
 * The redirects table now has a public read endpoint
 * (GET /api/v1/redirects/resolve?path=), but it's populated through the
 * admin dashboard, which doesn't exist yet (Session B) — so it's a
 * currently-growing, partially-seeded table (verified live: 14 of these
 * same 15 paths are already registered), not the empty one it was when
 * LEGACY_REDIRECTS above was written, and not the complete one it will
 * eventually be either. Three layers, each only able to improve on the
 * one before it:
 *
 *   1. LEGACY_REDIRECTS above — synchronous, always checked first, never
 *      removed. Works even if the backend is completely unreachable.
 *   2. RESOLVED_REDIRECTS below, warmed once at process start (not tied
 *      to any request) for exactly the 15 paths LEGACY_REDIRECTS already
 *      knows about. A 200 here *overrides* the hardcoded guess; a 404
 *      leaves it untouched — so this can only ever correct a guess, never
 *      make one worse. This is where the six unconfirmed English-mirror
 *      mappings get replaced by an authoritative answer the moment
 *      content ops registers them, with no deploy.
 *   3. (optional, env-gated, off by default) a lazy per-request lookup
 *      for paths neither of the above recognises, populating the same
 *      cache for next time. Off by default because the *first* visitor
 *      to such a URL still gets a 404 while the lookup is in flight —
 *      only worth enabling once the table is populated enough that a
 *      cold miss is the common case rather than the rare one.
 */
interface CachedRedirect {
  toPath: string;
  statusCode: number;
}

// Bounded (FIFO eviction) so crawler noise hitting many distinct
// nonexistent paths can't grow this without limit — shared by the boot
// warm and the optional lazy lookup, both of which just call
// rememberResolution() below.
const REDIRECT_CACHE_MAX = 1000;
const RESOLVED_REDIRECTS = new Map<string, CachedRedirect | null>();
// docs/42 §5.7(2): a "no redirect" answer used to be kept until the next
// restart — so a slug renamed after someone had visited the old URL once
// never redirected on this process. Negative answers now expire after ten
// minutes; positive ones stay (a rename only ever adds rows).
const NEGATIVE_REDIRECT_TTL_MS = 10 * 60 * 1000;
const NEGATIVE_UNTIL = new Map<string, number>();

function rememberResolution(path: string, resolved: CachedRedirect | null): void {
  if (RESOLVED_REDIRECTS.size >= REDIRECT_CACHE_MAX && !RESOLVED_REDIRECTS.has(path)) {
    const oldest = RESOLVED_REDIRECTS.keys().next().value; // Map iteration order is insertion order
    if (oldest !== undefined) {
      RESOLVED_REDIRECTS.delete(oldest);
      NEGATIVE_UNTIL.delete(oldest);
    }
  }
  RESOLVED_REDIRECTS.set(path, resolved);
  if (resolved) NEGATIVE_UNTIL.delete(path);
  else NEGATIVE_UNTIL.set(path, Date.now() + NEGATIVE_REDIRECT_TTL_MS);
}

/** Whether `path` has a still-valid answer cached — a redirect, or a "no
 * redirect" younger than the TTL. An expired negative is forgotten. */
function hasFreshResolution(path: string): boolean {
  if (!RESOLVED_REDIRECTS.has(path)) return false;
  if (RESOLVED_REDIRECTS.get(path)) return true;
  if ((NEGATIVE_UNTIL.get(path) ?? 0) > Date.now()) return true;
  RESOLVED_REDIRECTS.delete(path);
  NEGATIVE_UNTIL.delete(path);
  return false;
}

// docs/42 §5.7(2). The API stores a renamed slug's redirect without a locale
// (`/beneficiaries/<old>` → `/beneficiaries/<new>`, likewise for news,
// library items and products), but visitors request `/ar/beneficiaries/<old>`.
// A locale-prefixed path is also looked up without its prefix, and the
// prefix goes back on the target.
const LOCALE_PREFIXED = /^\/(ar|en)(\/.+)$/;
// The detail pages whose slug can be renamed — the only 404s worth asking
// the API about (renamedDetailRedirect, in the SSR handler).
// Library pages are `library/item/:slug` and `library/doc/:slug`
// (app.routes.ts); this used to say `library/items`, which no page uses, so a
// renamed library entry's old link always 404'd.
const RENAMEABLE_DETAIL = /^\/(ar|en)\/(beneficiaries|news|library\/(?:item|doc)|products)\/[^/]+\/?$/;

function withLocale(locale: string, toPath: string): string {
  return /^\/(ar|en)(\/|$)/.test(toPath) ? toPath : `/${locale}${toPath}`;
}

/** For a locale-prefixed detail path that rendered as a 404: the redirect
 * the API holds for its unprefixed form, if any — remembered for next time
 * (the layer-2 lookup in the redirect middleware then answers it before
 * rendering). Never throws: resolveFromApi swallows every failure. */
async function renamedDetailRedirect(rawPath: string): Promise<{ statusCode: number; location: string } | null> {
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  const prefixed = LOCALE_PREFIXED.exec(path);
  if (!prefixed || !RENAMEABLE_DETAIL.test(path)) return null;
  const unprefixed = prefixed[2].replace(/\/$/, '');
  const resolved = await resolveFromApi(unprefixed);
  if (!resolved) return null;
  rememberResolution(unprefixed, resolved);
  return { statusCode: resolved.statusCode, location: withLocale(prefixed[1], resolved.toPath) };
}

// isSafeRedirectTarget (src/redirect-target.ts, review W4) applies only to
// layers 2/3; LEGACY_REDIRECTS' own targets never pass through it.

async function resolveFromApi(path: string): Promise<CachedRedirect | null> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/v1/redirects/resolve?path=${encodeURIComponent(path)}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null; // 404 (not registered), or any other failure — treated the same as "no answer yet"
    const body = (await res.json()) as { toPath?: string; statusCode?: number };
    if (!body.toPath || !isSafeRedirectTarget(body.toPath)) return null;
    return { toPath: body.toPath, statusCode: body.statusCode ?? 301 };
  } catch {
    return null; // timeout, network error, malformed JSON — never let this hold up a response
  }
}

// Fired once at process start, awaited by nothing — a slow or
// unreachable backend here never delays a real request. Only re-runs on
// the next deploy/restart, not periodically; acceptable here since this
// process is redeployed per release rather than being long-lived.
async function warmRedirectCache(): Promise<void> {
  const outcomes = await Promise.allSettled([...LEGACY_REDIRECTS.keys()].map(async (path) => [path, await resolveFromApi(path)] as const));
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled' && outcome.value[1]) {
      rememberResolution(outcome.value[0], outcome.value[1]);
    }
  }
}
void warmRedirectCache();

// Layer 3 above needs a real table row to have any value; enable once
// there's enough of the table populated that a cold miss (a 404 for the
// first visitor, corrected only for the next) is worth the extra request
// on every otherwise-unmatched path.
const REDIRECT_LAZY_LOOKUP = process.env['REDIRECT_LAZY_LOOKUP'] === '1';

// Doc 50 §7.3: `/:lang/store` used to be an in-app "coming soon" page. The
// donation store is now its own site (core/store-link.ts), so the old path
// sends visitors there, in the same locale, instead of to an empty page.
app.use((req, res, next) => {
  const m = /^\/(ar|en)\/store\/?$/.exec(req.path);
  if (!m) return next();
  return res.redirect(301, storeHref(m[1] as 'ar' | 'en'));
});

// A single middleware, not per-route `app.get()` patterns: Express (with
// this app's default routing config) does not URL-decode `req.path` before
// matching, so a declarative route pattern containing literal Arabic
// characters never matches an incoming percent-encoded URL — decoding it
// ourselves here is the reliable way to match the Arabic-slug legacy paths.
app.use((req, res, next) => {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    // Malformed percent-encoding (e.g. `GET /%zz`) throws a `URIError`.
    // Not a legacy URL by definition, and NOT safe to hand to `next()`
    // either: Angular's own SSR router does the identical
    // `decodeURIComponent` on the same path while matching routes
    // (`getPathSegments` inside `main.server.mjs`), throws the same
    // `URIError`, and that rejection lands in the SSR catch-all's
    // `.catch(next)` below — which resolves to Express's default error
    // handler and a raw 500 page, stack trace and all. Ending the request
    // here with a plain 400 is the only point in the chain that has
    // already proven the path can't be decoded.
    return res.status(400).type('text/plain').send('Bad Request');
  }
  // Keyed on the `p` param alone, not the raw query string (plan smaller
  // items): every `?p=` entry in LEGACY_REDIRECTS is that one param, so a
  // link surviving with extra tracking params tacked on —
  // `?p=7497&utm_source=x`, the kind of URL that actually gets shared —
  // used to miss the redirect entirely because the full query string no
  // longer matched the map's key exactly.
  const pParam = typeof req.query['p'] === 'string' ? req.query['p'] : undefined;
  const pKey = pParam ? `/?p=${pParam}` : undefined;

  // Layers 2/3: an authoritative backend answer, if one's been cached —
  // wins over layer 1's hardcoded guess when both exist.
  for (const key of [pKey, decodedPath, `${decodedPath}/`]) {
    if (!key) continue;
    const resolved = RESOLVED_REDIRECTS.get(key);
    if (resolved) {
      // Same clamp as layer 1, and for the same reason (plan W1.1): this
      // cache is warmed from the backend at boot (warmRedirectCache above),
      // and the backend seeds all six unconfirmed English-mirror keys as
      // 301 by default (resolveFromApi's `statusCode ?? 301`). Without this
      // clamp, an unconfirmed guess that happens to already be registered
      // in the `redirects` table would be served as a permanent redirect
      // through this layer even though LEGACY_REDIRECTS' own layer-1 entry
      // for the same key is deliberately a 302 — defeating the whole point
      // of keeping guesses correctable until confirmed (doc 31 section 10.2, M7).
      const isUnconfirmed = UNCONFIRMED_LEGACY_KEYS.has(key);
      return res.redirect(isUnconfirmed ? 302 : resolved.statusCode, resolved.toPath);
    }
  }

  // docs/42 §5.7(2): the same cache, for a locale-prefixed path's
  // unprefixed form.
  const prefixed = LOCALE_PREFIXED.exec(decodedPath);
  const unprefixed = prefixed ? prefixed[2].replace(/\/$/, '') : null;
  if (prefixed && unprefixed) {
    const resolved = RESOLVED_REDIRECTS.get(unprefixed);
    if (resolved) return res.redirect(resolved.statusCode, withLocale(prefixed[1], resolved.toPath));
  }

  // Layer 1: the hardcoded map, always available synchronously.
  const target = (pKey && LEGACY_REDIRECTS.get(pKey)) ?? LEGACY_REDIRECTS.get(decodedPath) ?? LEGACY_REDIRECTS.get(`${decodedPath}/`);
  if (target) {
    const isUnconfirmed = (pKey && UNCONFIRMED_LEGACY_KEYS.has(pKey)) ?? false;
    return res.redirect(isUnconfirmed ? 302 : 301, target);
  }

  // Layer 3 (optional): nothing matched. Never block this request on the
  // lookup — resolve in the background and cache the answer (including a
  // negative one) for the next visitor to this exact path. Restricted to
  // document requests so an asset 404 (a missing image, a stray .map
  // file) doesn't spend an API round trip on a path that was never going
  // to be a page redirect.
  if (REDIRECT_LAZY_LOOKUP && req.accepts('html') && !hasFreshResolution(decodedPath)) {
    void resolveFromApi(decodedPath).then((resolved) => rememberResolution(decodedPath, resolved));
  }

  next();
});

const LOCALES = ['ar', 'en'];
const STATIC_ROUTES = [
  '',
  'gate',
  'library/audios',
  'library/videos',
  'library/podcasts',
  'library/images',
  'library/books',
  'library/files',
  // Doc 52 §1.4: the assembly hub; §1.5: the eight document pages.
  'governance/general-assembly',
  'governance/assembly-members',
  'governance/board-members',
  'governance/assembly-meetings',
  'governance/board-meetings',
  'governance/plans',
  'governance/strategic-plans',
  'governance/financial-reports',
  'governance/reports',
  'governance/policies',
  'governance/regulations',
  'governance/committees',
  'governance/governance',
  'beneficiaries',
  // Doc 52 §3.1.
  'partners',
  // Doc 46 F1–F3.
  'governance/licensing',
  // 018.
  'about',
  'about/vision',
  'about/org-structure',
  'contact',
  'donate',
];

// One value per process, not per request: there is no per-page revision
// timestamp anywhere in this stack (no CMS field is plumbed through to the
// frontend), so "since this deployment" is the most honest `lastmod` this
// static route list can offer — it's still directionally correct for
// semi-static marketing content, and better than a fresh timestamp on
// every request, which would misrepresent every page as having just
// changed on every single crawl.
const DEPLOY_TIME = new Date().toISOString();

function localeUrl(locale: string, route: string): string {
  return `${environment.siteOrigin}/${locale}${route ? `/${route}` : ''}`;
}

function sitemapEntry(route: string, lastmod: string): string[] {
  return LOCALES.map((locale) => {
    const alternates = [...LOCALES, 'x-default']
      .map((hreflang) => {
        const href = localeUrl(hreflang === 'x-default' ? 'ar' : hreflang, route);
        return `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}" />`;
      })
      .join('\n');
    return `  <url>\n    <loc>${localeUrl(locale, route)}</loc>\n    <lastmod>${lastmod}</lastmod>\n${alternates}\n  </url>`;
  });
}

// docs/42 §5.4 / doc 52 §2: the sitemap's per-page URLs, each with its own
// `updatedAt` as <lastmod>. Every fetch is bounded like resolveFromApi
// (1.5s) and run in parallel; any failure (API down, slow, malformed) falls
// back to the static list alone — a sitemap missing a few pages beats one
// that errors.
const SITEMAP_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** GET /api/v1<path> as an array of objects, or [] on any failure. */
async function sitemapRows(path: string): Promise<Record<string, unknown>[]> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/v1${path}`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object') : [];
  } catch {
    return [];
  }
}

/** A W3C datetime for <lastmod>, or null — an unparseable value is dropped, never written raw into the XML. */
function lastmodOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

async function beneficiarySlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  return (await sitemapRows('/beneficiaries/slugs')).flatMap((r) => {
    const updatedAt = lastmodOf(r['updatedAt']);
    return typeof r['slug'] === 'string' && SITEMAP_SLUG_RE.test(r['slug']) && updatedAt ? [{ slug: r['slug'], updatedAt }] : [];
  });
}

// Doc 52 §3.1: one URL per published partner (its page is reachable whatever
// its placement flags). Same bounds and fallback as beneficiarySlugs.
async function partnerSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  return (await sitemapRows('/partners/slugs')).flatMap((r) => {
    const updatedAt = lastmodOf(r['updatedAt']);
    return typeof r['slug'] === 'string' && SITEMAP_SLUG_RE.test(r['slug']) && updatedAt ? [{ slug: r['slug'], updatedAt }] : [];
  });
}

// Doc 52 §2: every published member's profile page, under its body's
// members page (MEMBER_PAGE_OF, shared with the app).
async function memberPages(): Promise<{ path: string; updatedAt: string }[]> {
  return (await sitemapRows('/governance/member-ids')).flatMap((r) => {
    const updatedAt = lastmodOf(r['updatedAt']);
    const body = r['bodySlug'];
    const ok = typeof r['id'] === 'string' && /^[1-9]\d{0,19}$/.test(r['id']) && typeof body === 'string' && Object.hasOwn(MEMBER_PAGE_OF, body) && updatedAt;
    return ok ? [{ path: `governance/${MEMBER_PAGE_OF[body as keyof typeof MEMBER_PAGE_OF]}/${r['id']}`, updatedAt: updatedAt! }] : [];
  });
}

app.get('/sitemap.xml', async (_req, res) => {
  // C6: a staging box's environment.siteOrigin is still the production value
  // (environment.siteOrigin is a build-time constant — see its own header
  // comment), so a real sitemap here would hand a crawler production URLs
  // to index off a box nobody has confirmed the domain for yet.
  if (SITE_STAGING) return res.status(404).end();
  const entries = STATIC_ROUTES.flatMap((route) => sitemapEntry(route, DEPLOY_TIME));
  const [beneficiaries, partners, members] = await Promise.all([beneficiarySlugs(), partnerSlugs(), memberPages()]);
  for (const row of beneficiaries) entries.push(...sitemapEntry(`beneficiaries/${row.slug}`, row.updatedAt));
  for (const row of partners) entries.push(...sitemapEntry(`partners/${row.slug}`, row.updatedAt));
  for (const row of members) entries.push(...sitemapEntry(row.path, row.updatedAt));
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>`;
  return res.type('application/xml').send(body);
});

app.get('/robots.txt', (_req, res) => {
  if (SITE_STAGING) return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  return res.type('text/plain').send(`User-agent: *\nDisallow: /admin/\nSitemap: ${environment.siteOrigin}/sitemap.xml\n`);
});

/**
 * Static assets, served *ahead of* the SSR handler for exactly the
 * requests that need to bypass it — not a plain `app.use(express.static
 * (...))` positioned after it (plan M1's literal ask, and the first
 * thing tried here, verified broken before shipping it): this app's own
 * app.routes.server.ts ends in `{path:'**',renderMode:RenderMode.Server}`,
 * so Angular's router matches *every* path, including a hashed JS
 * chunk's own filename — the SSR handler below would then always render
 * something (the SPA shell, which redirects unmatched client-side paths
 * to /ar) and never call `next()`, so a static middleware registered
 * strictly after it would never run for anything at all, breaking every
 * script/style/font request on the site. Calling the static middleware
 * directly for asset-shaped requests, here, is what actually lets it win
 * for those specific paths while every page route still reaches the SSR
 * handler untouched.
 *
 * "Asset-shaped" = the URL's last path segment contains a `.` — no real
 * Angular route in this app (`/ar`, `/en/library/audios`, ...) ever
 * does, so this is a reliable, cheap distinction for this specific
 * route table, not a general-purpose content-type sniff.
 *
 * Any `.html` file under the asset-shaped branch is rejected outright
 * (plan W1.4 / N3), not just `dist/*​/browser/index.csr.html`: that one
 * is the client-only bootstrap artifact Angular's build always emits
 * alongside the real SSR entry, never a page meant to be requested
 * directly — it carries `ngCspNonce="__CSP_NONCE__"` verbatim (the SSR
 * handler below is what replaces that placeholder for a real render) —
 * but the original fix only matched that one filename by string, which
 * left every OTHER `.html` reachable through this same branch (a future
 * prerender output, a vendored demo page) served verbatim, nonce
 * placeholder and all, on a guessable URL. There is no legitimate reason
 * for this app to serve a static `.html` file at all — everything real
 * goes through the SSR handler below.
 */
// Plan L7: angular.json's assets glob ({glob:'**/*', input:'public'})
// copies this handful of files into the browser dist root verbatim —
// outputHashing:'all' only fingerprints Angular's OWN build output (the
// JS/CSS chunks below), never a copied asset's filename. The single
// maxAge:'1y' mount was therefore serving the sprite, the favicon and all
// 8 self-hosted font files as immutable-for-a-year under names that never
// change: replace any of them and a visitor's cached copy — and any CDN
// sitting in front of this app — keeps the old one for up to a year with
// nothing to invalidate it. Checked first, against a short allowlist
// rather than a directory listing (this app ships no separate 'public'
// folder at runtime — angular.json already merged it into the same
// browserDistFolder above), so an unrelated future addition to
// dist/*/browser/ doesn't silently inherit the short cache lifetime by
// accident.
const UNHASHED_PUBLIC_ASSETS = new Set([
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
  'logo-sprite.svg',
  'theme-init.js',
  'fonts/ibm-plex-mono-400-latin.woff2',
  'fonts/ibm-plex-sans-arabic-400-arabic.woff2',
  'fonts/ibm-plex-sans-arabic-400-latin.woff2',
  'fonts/ibm-plex-sans-arabic-500-arabic.woff2',
  'fonts/ibm-plex-sans-arabic-500-latin.woff2',
  'fonts/ibm-plex-sans-arabic-600-arabic.woff2',
  'fonts/ibm-plex-sans-arabic-600-latin.woff2',
  'fonts/ibm-plex-sans-latin-var.woff2',
]);
// Perf pass 1.6: one day, up from one hour. These change rarely and a
// stale copy for a day is harmless (theme-init.js only reads
// localStorage; a font face is the same glyphs). `etag` still lets a
// browser revalidate cheaply after that.
const unhashedPublicAssets = express.static(browserDistFolder, {
  maxAge: '1d',
  etag: true,
  index: false,
  redirect: false,
});
// Content-hashed names never change content, so `immutable` stops the
// browser revalidating them on reload (perf pass 1.6).
const staticAssets = express.static(browserDistFolder, {
  maxAge: '1y',
  immutable: true,
  index: false,
  redirect: false,
});
app.use((req, res, next) => {
  if (req.path.endsWith('.html')) return res.status(404).end();
  const lastSegment = req.path.slice(req.path.lastIndexOf('/') + 1);
  if (!lastSegment.includes('.')) return next();
  if (UNHASHED_PUBLIC_ASSETS.has(req.path.replace(/^\//, ''))) {
    return unhashedPublicAssets(req, res, next);
  }
  return staticAssets(req, res, next);
});

/**
 * Handle all other requests by rendering the Angular application.
 *
 * Registered as `app.use(...)` with no path pattern — not `app.get('**', ...)`
 * (Express 4 syntax). Express 5 ships path-to-regexp 8, which removed bare
 * `*`/`**` wildcards entirely and throws `Unexpected * at index 0` when such
 * a route is registered; since this is the catch-all that serves the whole
 * app, that throw would mean nothing renders at all.
 */
app.use((req, res, next) => {
  const nonce = res.locals['cspNonce'] as string;
  // The page render's own HttpClient calls are relative (/api/v1/...), and
  // @angular/platform-server resolves a relative HttpClient URL against
  // PlatformLocation, which @angular/ssr populates from this same
  // request's Host header (createRequestUrl, in @angular/ssr/node) — so
  // without this, the SSR render's own API calls go out to the public
  // domain, through whatever reverse proxy sits in front of this process,
  // and back in to this same process: a full network round trip for a
  // call this process could serve itself over loopback. The /api proxy
  // above is already mounted on this same Express app, so pointing the
  // resolved origin at our own loopback address just short-circuits that
  // detour. Nothing user-visible reads the request host — environment.siteOrigin
  // (environments/environment.ts) is a constant, used by seo.service.ts and the
  // sitemap.
  //
  // This also changes what @angular/ssr's own SSRF guard validates the
  // *page* request's host against (createWebRequestFromNodeRequest uses
  // the same Host header for both), so '127.0.0.1' has to be allowed, or
  // every render 400s with "Header \"host\" ... is not allowed" —
  // verified by hitting that exact failure before allowing it. That
  // allowlist is configured in *two* unrelated places, and only one of
  // them applies at a time:
  //
  //   * `ng build` / the standalone server: angular.json's
  //     build.options.security.allowedHosts, which is baked into
  //     dist/.../angular-app-engine-manifest.mjs.
  //   * `ng serve`: the dev-server builder *overwrites* that manifest's
  //     allowedHosts wholesale with the serve target's own
  //     `allowedHosts` option plus the dev-server host (see
  //     @angular/build dev-server/vite/index.js), so the build-side list
  //     is ignored there entirely and '127.0.0.1' has to be repeated
  //     under angular.json's serve.options.allowedHosts as well.
  //
  // The override itself is gated on IS_STANDALONE_SERVER (see that
  // constant): under `ng serve` there is nothing listening on PORT, so
  // rewriting the host to 127.0.0.1:4000 would point every SSR-side
  // HttpClient call at a closed port. Leaving the dev server's own host
  // in place instead sends them back into the dev server, where
  // proxy.conf.mjs forwards /api and /files to the real backend.
  //
  // Verified empirically (not just by reading the cache-eligibility
  // source) that this doesn't break the HTTP transfer-cache match between
  // server and client: the cache key is computed from the *relative* URL
  // as given to HttpClient.get() (e.g. '/api/v1/home'), before
  // @angular/platform-server's own interceptor absolutizes it against
  // PlatformLocation for the actual fetch — so the loopback origin this
  // line introduces never reaches the cache-key computation, and
  // read_network_requests after hydration shows zero /api/v1/* calls.
  // app.config.server.ts's HTTP_TRANSFER_CACHE_ORIGIN_MAP is kept as a
  // defensive no-op in case that internal ordering ever changes.
  //
  // Review W1: the Host header alone is not enough — @angular/ssr prefers
  // X-Forwarded-Host/-Proto/-Port over it, and the edge proxy sends them,
  // so those are dropped too (see src/ssr-loopback.ts). This handler is
  // the last middleware, so nothing after it reads them; req.protocol and
  // req.ip were not needed by anything above it either (the CSP has no
  // host-specific source, and every redirect above is a relative path).
  if (IS_STANDALONE_SERVER) {
    pinSsrRequestToLoopback(req.headers, PORT);
  }
  // Perf pass 1.7: one render, cached for 60s per URL (src/ssr-cache.ts).
  // The page is stored as rendered, nonce placeholder included; everything
  // per-request (the nonce, Cache-Control, the 404 redirect lookup) happens
  // below, on every response, hit or miss.
  const render = async (): Promise<CachedPage | null> => {
    const response = await angularApp.handle(req);
    if (!response) return null;
    // Buffering the body gives up true response streaming. Even with
    // @defer blocks, SSR renders their full content into the one document
    // (incremental hydration only defers the client side), so the response
    // is complete when .handle() resolves and nothing streaming is lost.
    let html = await response.text();
    if (req.path === '/admin' || req.path.startsWith('/admin/')) html = html.replace(FONT_PRELOAD_RE, '');
    else if (req.path === '/en' || req.path.startsWith('/en/')) html = preloadLatinFont(html);
    const headers: [string, string][] = [];
    // content-length is stale once the nonce is swapped in; let it be recomputed.
    response.headers.forEach((value, name) => {
      if (name !== 'content-length') headers.push([name, value]);
    });
    return { status: response.status, statusText: response.statusText, headers, body: html };
  };
  const cacheKey = ssrCacheKey(req);
  (cacheKey ? ssrCache.getOrRender(cacheKey, render) : render().then((page) => ({ page, hit: false })))
    .then(async ({ page, hit }) => {
      if (!page) return next();
      // docs/42 §5.7(2): a renamed post's old link has to redirect on the
      // very first visit — layer 3 above is fire-and-forget (and off by
      // default), so that visitor would get a 404. The lookup is awaited
      // (resolveFromApi's own 1.5s bound), and only where it can matter: an
      // HTML GET for a locale-prefixed detail page that has just rendered as
      // a 404. A live post never pays for it, and nothing negative is cached
      // for these paths. (Awaiting it before rendering, with the misses
      // cached, 404'd an old link for ten minutes whenever the page had been
      // opened shortly before the rename — an editor previewing and then
      // renaming does exactly that; scripts/e2e-beneficiaries.mjs caught
      // it.) The API caches /redirects/resolve and clears it on every
      // rename, so a lookup costs one cheap call.
      if (page.status === 404 && req.method === 'GET' && req.accepts('html')) {
        const redirect = await renamedDetailRedirect(req.path);
        if (redirect) return res.redirect(redirect.statusCode, redirect.location);
      }
      // `private`, not a public edge cache (plan M2, decided
      // deliberately): NFR-02 asks for HTML to be edge-cacheable for
      // >=60s, but every response here embeds a single-use, per-request
      // CSP nonce baked into the HTML itself (replaceAll below) — a
      // shared cache serving that same response to a second visitor
      // would hand them a nonce that doesn't match their own request's
      // CSP header, and a CDN that ever splits header/body caching would
      // break the policy outright. Dropping the HTML edge cache is the
      // safe choice; hashed static assets (served above) keep their
      // `max-age=31536000` untouched, which is most of this app's actual
      // cacheable weight anyway. Recorded as an accepted trade-off in
      // ../../docs/20-production-deploy-checklist.md (this repo has no
      // docs/ of its own — see this repo's README). This also means a 404
      // response (a genuinely unmatched path, or a legacy redirect not
      // yet in the table) is never cached either — previously it was,
      // for the same 60s, which is what let a visitor arriving right
      // after another visitor's 404 get served that same cached 404 even
      // after the underlying path started resolving.
      // Unconditional (plan W1.3 / N2): this used to skip /admin, on the
      // theory that admin routes weren't server-rendered yet
      // (app.routes.server.ts had admin/** as RenderMode.Client at the
      // time). But the nonce rewrite two lines below already runs for
      // every path with no such exception, so the one route family this
      // carve-out exempted from 'private' was exactly the
      // authenticated one — and it must land before Session B mounts a
      // real /admin route tree (P7/B0).
      // Perf pass 1.6: `no-cache`, not `no-store`. `private` is what keeps
      // shared caches out (the nonce reasoning above still holds); `no-cache`
      // only makes the browser revalidate before reuse, and — unlike
      // `no-store` — leaves the page eligible for the back/forward cache, so
      // Back is instant instead of a fresh render.
      const headers = new Headers(page.headers);
      headers.delete(SSR_DEGRADED_HEADER); // internal: only for the cache's decision above
      headers.set('Cache-Control', 'private, no-cache');
      if (cacheKey) headers.set('X-SSR-Cache', hit ? 'hit' : 'miss');
      // Plan W1-2b: swap the build-time placeholder for this request's
      // real nonce — the same value already sent in the CSP header above.
      const finalResponse = new Response(page.body.replaceAll(CSP_NONCE_PLACEHOLDER, nonce), {
        status: page.status,
        statusText: page.statusText,
        headers,
      });
      return writeResponseToNodeResponse(finalResponse, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (IS_STANDALONE_SERVER) {
  app.listen(PORT, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${PORT}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
