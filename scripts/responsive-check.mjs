#!/usr/bin/env node
/**
 * Responsive/tap-target regression check (docs/39-ui-ux-review-and-plan.md
 * §3 item 17, promoted to docs/40-ui-ux-pass-2-prompt.md S0.4 — build the
 * safety net before changing anything), extended for docs/42 Phase 3.
 * Every check runs in the light and the dark theme (the device setting,
 * emulated). Renders every admin route given a saved session (first, and once with an
 * editor dialog open), then every public route, at 360, 390, 768, 820, 960,
 * 1024, 1280 and 1440px wide plus an 844×390 landscape phone, and fails
 * (exit 1) on:
 *
 *   - horizontal overflow (`documentElement.scrollWidth` past the
 *     viewport), listing the offending elements;
 *   - at every width ≤ 820 and on the landscape phone, interactive elements
 *     smaller than 40×40 that are actually visible, and text fields whose
 *     font is under 16px (iOS Safari zooms the page into those on focus);
 *   - at every width, an interactive element the sticky `.hdr` or `.adm-bar`
 *     covers: anything at all on the unscrolled page, and anything inside a
 *     stuck sticky/fixed box once the page scrolls (the class of bug behind
 *     docs/42 §1b);
 *   - at every width and in both themes, text under WCAG AA contrast (4.5:1,
 *     3:1 for large text) — strict, no allowlist (docs/42 Phase 4);
 *   - once, the wrong theme on first paint (theme-init.js alone, scripts
 *     otherwise blocked) for a stored choice vs. the device setting;
 *   - at every width, a page with no way to navigate on screen (neither the
 *     header nav nor its burger, or in the admin, the admin bar);
 *   - admin at 1280px, a side-nav group toggle or filter box that something
 *     else covers after the page scrolls 600px (docs/42 §1);
 *   - admin below 1000px, a drawer that is open (or a page that is inert)
 *     on arrival; at touch sizes, an admin nav row under 40px tall (measured
 *     with the drawer opened); from 1000px, a sidebar that doesn't scroll
 *     independently of the page (doc 50 §8.1).
 *
 * 960px is not on doc 42's list: it sits in the old 940–999px gap where the
 * admin showed no navigation bar at all, which the drawer switch moving to
 * 1000px closes — the no-navigation check at 960px keeps it closed. Screenshots go to
 * tmp/screens/<width>/<theme>/ (git-ignored, never committed).
 *
 * Plain Node ESM + the `playwright` package directly (no `@playwright/test`
 * runner) — this is a one-shot CLI check invoked from `npm run
 * check:responsive`, not a test suite with its own reporter. Browsers come
 * from `npx playwright install chromium`, run once by hand; nothing here
 * downloads one, so Hostinger's `npm ci` never tries to.
 *
 * Usage:
 *   npm run check:responsive                  # public only (default)
 *   npm run check:responsive -- --admin        # admin only (needs ADMIN_STATE)
 *   npm run check:responsive -- --public --admin
 *   npm run check:responsive -- --admin --widths=360,390   # a subset of sizes
 *   npm run check:responsive -- --themes=dark                 # one theme only
 *   npm run check:responsive -- --login        # open a headed browser, sign
 *                                               # in by hand, save ADMIN_STATE
 *   ADMIN_TEST_EMAIL=… ADMIN_TEST_PASSWORD=… npm run check:responsive -- --admin
 *                                               # sign in non-interactively
 *                                               # first (CI / a local test API)
 *
 * Env:
 *   BASE_URL     default http://localhost:4200
 *   ADMIN_STATE  default .auth/admin-state.json — a Playwright storageState
 *                file. Never commit it (see .gitignore) and never put
 *                credentials in this file.
 *   ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD
 *                optional, for `--admin`: sign in through the API (falling
 *                back to the login form) and save ADMIN_STATE, instead of
 *                the headed `--login`. Read from the environment only —
 *                meant for a test account on a local/staging API.
 */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = process.env.BASE_URL || 'http://localhost:4200';
const ADMIN_STATE = process.env.ADMIN_STATE || '.auth/admin-state.json';
const OUT_DIR = 'tmp/screens';

const args = process.argv.slice(2);
const doLogin = args.includes('--login');
const wantPublic = args.includes('--public');
const wantAdmin = args.includes('--admin');

// Every public route from `app.routes.ts`'s `langSegmentMatcher` children,
// at the `/ar` and `/en` gates, plus one 404 (both 404 branches —
// `langSegmentMatcher` failing to match vs. matching then falling through
// to the shell's own `**` — render the identical NotFoundComponent, so one
// URL is enough; see the S0.4 exploration notes).
const PUBLIC_ROUTES = [
  '/ar',
  '/en',
  '/ar/library/audios',
  // docs/42 Phase 3: the library with a language filter too (Phase 2's
  // heading + "All languages" chip), and one English library page.
  '/ar/library/audios?itemLang=ha',
  '/en/library/videos',
  '/ar/library/videos',
  '/ar/library/podcasts',
  '/ar/library/images',
  // Library redesign: the cross-type section (also what a language chip
  // opens), books and files, and one English "all".
  '/ar/library/all',
  '/ar/library/all?itemLang=am',
  '/en/library/all',
  '/ar/library/books',
  '/ar/library/files',
  '/ar/governance/assembly-members',
  '/ar/governance/board-members',
  '/ar/governance/assembly-meetings',
  '/ar/governance/board-meetings',
  '/ar/governance/plans',
  '/ar/governance/reports',
  '/ar/governance/policies',
  '/ar/governance/governance',
  // Doc 52 §1.4–1.5: the assembly hub and the four new document pages.
  '/ar/governance/general-assembly',
  '/en/governance/general-assembly',
  '/ar/governance/strategic-plans',
  '/ar/governance/financial-reports',
  '/ar/governance/regulations',
  '/ar/governance/committees',
  '/ar/gate',
  '/en/gate',
  // docs/42 Phase 5: the Beneficiaries list in both languages (a post page is
  // looked up at run time, below).
  '/ar/beneficiaries',
  '/en/beneficiaries',
  // Doc 46 F1–F3.
  '/ar/governance/licensing',
  '/en/governance/licensing',
  '/ar/contact',
  '/en/contact',
  '/ar/donate',
  '/en/donate',
  // Doc 50 §7.3.
  '/ar/store',
  '/en/store',
  // Doc 50 §2.4 (a post page is looked up at run time, below).
  '/ar/news',
  '/en/news',
  '/ar/news?page=999',
  // Doc 52 §3.1 (a partner page is looked up at run time, below).
  '/ar/partners',
  '/en/partners',
  '/ar/__no-such-page__',
];

// A meeting detail page needs a real id, so it's looked up at run time
// (through BASE_URL's own /api proxy) and skipped with a warning when the
// API has none.
// The Beneficiaries post with the most attachments on the first page, so the
// image grid, PDF rows and share/prev/next all render; skipped with a warning
// when there are no published posts.
async function beneficiaryPostRoutes() {
  try {
    const res = await fetch(new URL('/api/v1/beneficiaries?limit=12', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const cards = (await res.json())?.data ?? [];
    if (!cards.length) return [];
    const best = [...cards].sort((a, b) => b.attachmentCounts.image + b.attachmentCounts.pdf - (a.attachmentCounts.image + a.attachmentCounts.pdf))[0];
    return [`/ar/beneficiaries/${best.slug}`, `/en/beneficiaries/${best.slug}`];
  } catch {
    return [];
  }
}

// Doc 50 §2.5: the newest post (it has an older neighbour when there are
// two or more), in both languages, plus an unknown slug (the 404 page).
async function newsPostRoutes() {
  try {
    const res = await fetch(new URL('/api/v1/news?limit=1', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const slug = (await res.json())?.data?.[0]?.slug;
    return slug ? [`/ar/news/${slug}`, `/en/news/${slug}`, '/ar/news/__no-such-post__'] : [];
  } catch {
    return [];
  }
}

// Library redesign: the first entry of the cross-type feed and the first
// book/file, each on its own page, plus an unknown item (a 404).
async function libraryEntryRoutes() {
  try {
    const res = await fetch(new URL('/api/v1/library/all?limit=48', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const rows = (await res.json())?.data ?? [];
    const item = rows.find((r) => r.kind === 'item');
    const doc = rows.find((r) => r.kind === 'document');
    return [
      ...(item ? [`/ar/library/item/${item.slug}`, `/en/library/item/${item.slug}`] : []),
      ...(doc ? [`/ar/library/doc/${doc.slug}`] : []),
      '/ar/library/item/no-such-item',
    ];
  } catch {
    return [];
  }
}

// Doc 52 §3.2: the first partner's page in both languages, plus an unknown
// slug (a 404).
async function partnerRoutes() {
  try {
    const res = await fetch(new URL('/api/v1/partners/slugs', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const slug = (await res.json())?.[0]?.slug;
    return slug ? [`/ar/partners/${slug}`, `/en/partners/${slug}`, '/ar/partners/no-such-partner'] : [];
  } catch {
    return [];
  }
}

// Doc 50 §3.3: the first board member's profile in both languages, plus the
// same id under the other body (a redirect) and an unknown id (a 404).
async function memberProfileRoutes() {
  try {
    const res = await fetch(new URL('/api/v1/governance/bodies/board/members', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const members = (await res.json())?.members ?? [];
    const m = members[0];
    return m ? [`/ar/governance/board-members/${m.id}`, `/en/governance/board-members/${m.id}`, `/ar/governance/assembly-members/${m.id}`, '/ar/governance/board-members/999999999'] : [];
  } catch {
    return [];
  }
}

async function meetingDetailRoute() {
  try {
    const res = await fetch(new URL('/api/v1/governance/bodies/board/meetings', BASE_URL), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const id = (await res.json())?.meetings?.[0]?.id;
    return id ? `/ar/governance/board-meetings/${id}` : null;
  } catch {
    return null;
  }
}

// Every route in `admin.routes.ts` behind `adminAuthGuard`, prefixed with
// `/admin`. The four guest routes (login/forgot/reset/accept) are
// deliberately not here — they need no session and are cheap to eyeball by
// hand; adding them would also mean deciding what "undersized tap target"
// means for a page whose only job is one login form.
const ADMIN_ROUTES = [
  '/admin',
  '/admin/account/sessions',
  '/admin/account/password',
  '/admin/hero',
  '/admin/settings',
  '/admin/gate',
  '/admin/media',
  '/admin/submissions',
  '/admin/audit',
  '/admin/users',
  '/admin/ops/mail-settings',
  '/admin/ops/mail-templates',
  '/admin/ops/mail-log',
  '/admin/ops/cache',
  '/admin/partners',
  '/admin/stats',
  '/admin/news',
  '/admin/products',
  '/admin/contact',
  '/admin/about',
  '/admin/features',
  '/admin/library/audios',
  '/admin/library/videos',
  '/admin/library/podcasts',
  '/admin/library/images',
  // Library redesign: one screen for all six types (books and files too).
  '/admin/library/books',
  '/admin/library/files',
  '/admin/governance/members',
  '/admin/governance/meetings',
  // Doc 52 §1.6: the assembly screen, one document screen per category
  // (two shown: a by_year and a by_order one) and the all-documents screen.
  '/admin/governance/assembly',
  '/admin/governance/docs/strategic-plans',
  '/admin/governance/docs/regulations',
  '/admin/governance/docs',
  '/admin/beneficiaries',
  // Doc 46 F4.
  '/admin/licences',
  '/admin/submissions?type=complaint',
  // docs/42 Phase 5: the Beneficiaries editor, on an existing post so the
  // attachments panel renders inside it.
  { path: '/admin/beneficiaries', label: 'beneficiaries-editor', open: '.adm-main .panel button.btn-quiet.xs:not([aria-label]):visible', waitFor: '.modal.open app-adm-attachments .adm-att' },
  // docs/42 Phase 3: at least one editor dialog, opened — the landscape-phone
  // 68vh body cap and the dialog's own tap targets only exist in this state.
  { path: '/admin/news', label: 'news-editor', open: '.adm-h .btn-primary', waitFor: '.modal.open' },
  // Doc 52 §3.4: the partners dashboard's editor (its three panels are on /admin/partners above).
  { path: '/admin/partners', label: 'partners-editor', open: '.adm-h .btn-primary', waitFor: '.modal.open' },
  // Library redesign: the paste-first wizard, opened on "Add item".
  { path: '/admin/library/videos', label: 'library-wizard', open: '.adm-h .btn-primary', waitFor: '.modal.open .lw' },
];

// isMobile+hasTouch is a Chromium-only context option (device emulation),
// not just a viewport size — it's what makes the phone menu etc. behave as a
// touch UI rather than a narrowed desktop window. Tablets get touch without
// isMobile (iPadOS Safari presents itself as a desktop browser).
// `touch: true` = run the tap-target and input-font checks at this size.
const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const VIEWPORTS = [
  { name: '360', touch: true, context: { viewport: { width: 360, height: 780 }, ...PHONE } },
  { name: '390', touch: true, context: { viewport: { width: 390, height: 844 }, ...PHONE } },
  { name: '844x390', touch: true, context: { viewport: { width: 844, height: 390 }, ...PHONE } },
  { name: '768', touch: true, context: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
  { name: '820', touch: true, context: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
  { name: '960', touch: false, context: { viewport: { width: 960, height: 800 } } },
  // Doc 50 §7.4: the header now carries six nav items plus the store and
  // language buttons; 1000 (the burger breakpoint) and 1100 are the tightest.
  { name: '1000', touch: false, context: { viewport: { width: 1000, height: 800 } } },
  { name: '1024', touch: false, context: { viewport: { width: 1024, height: 768 } } },
  { name: '1100', touch: false, context: { viewport: { width: 1100, height: 800 } } },
  // docs/42 §5.4: the header gains a nav item (Beneficiaries); 1000–1120px is
  // where it is tightest.
  { name: '1120', touch: false, context: { viewport: { width: 1120, height: 800 } } },
  { name: '1280', touch: false, context: { viewport: { width: 1280, height: 800 } } },
  { name: '1440', touch: false, context: { viewport: { width: 1440, height: 900 } } },
];
const MIN_INPUT_FONT = 16;

const MIN_TAP = 40;

function slugFor(routePath) {
  return routePath.replace(/^\//, '').replace(/[/?=&]/g, '-') || 'root';
}

/** Routes are plain paths, or `{ path, label, open, waitFor }` to click
 * something (an "add" button) before checking. */
function normalizeRoute(route) {
  return typeof route === 'string' ? { path: route, label: route } : { ...route, label: `${route.path} [${route.label}]` };
}

// In-page: does the document overflow its own viewport, and if so, which
// elements are responsible? Only `documentElement.scrollWidth >
// clientWidth` decides pass/fail — that's direction-agnostic (it fires the
// same way whether the overflow hangs off the right in LTR or the left in
// RTL). The offender walk below is diagnostic only, listing elements whose
// box crosses either edge.
//
// "ignore descendants of elements that are themselves overflow-x:
// auto|hidden" (S0.4): an element that scrolls or clips its own overflow
// internally isn't a layout bug, and neither is anything inside it — a
// wide table, a horizontally-snapping chip row, an `<iframe>`. Only the
// nearest such ancestor matters; walking past it would also suppress real
// bugs nested a level deeper for an unrelated reason.
function collectOverflow() {
  const de = document.documentElement;
  const overflowing = de.scrollWidth > de.clientWidth + 1;
  if (!overflowing) return { overflowing: false, offenders: [] };

  const vw = de.clientWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;

    let skip = false;
    for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const ax = getComputedStyle(ancestor).overflowX;
      if (ax === 'auto' || ax === 'hidden' || ax === 'scroll' || ax === 'clip') {
        skip = true;
        break;
      }
    }
    if (skip) continue;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue; // not laid out
    if (rect.right > vw + 1 || rect.left < -1) {
      const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
      offenders.push(`${el.tagName.toLowerCase()}${cls} [left=${Math.round(rect.left)} right=${Math.round(rect.right)}] vw=${vw}`);
      if (offenders.length >= 15) break; // enough to diagnose, not a full page dump
    }
  }
  return { overflowing: true, offenders };
}

// In-page, touch sizes only (≤ 820px and the landscape phone): every visible
// interactive element under 40×40.
// Excluded, per S0.4: the skip link (`.sr` — off-screen until focused, so
// its layout box is meaningless as a tap target), inline text links inside
// CMS-authored `.prose` blocks (governance meeting resolutions, news
// bodies — real anchors, but prose text links were never meant to be
// thumb-sized), and footer links (a deliberately dense link list, plan
// 39's own footer item is about link *columns*, not target size; their
// height alone is checked by collectShortFooterLinks).
function collectUndersizedTargets() {
  // Inlined rather than closing over the module-level `MIN_TAP`:
  // `page.evaluate` serializes this function's source and runs it in the
  // browser's own JS realm, with no access to this file's scope.
  const MIN_TAP = 40;
  const bad = [];
  for (const el of document.querySelectorAll('a[href], button, input, select, summary')) {
    if (el.closest('.sr') || el.closest('.prose') || el.closest('footer')) continue;

    if (typeof el.checkVisibility === 'function') {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    } else {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue; // not laid out
    if (rect.right < 0 || rect.left > window.innerWidth) continue; // scrolled out of the viewport entirely
    if (rect.width < MIN_TAP || rect.height < MIN_TAP) {
      const text = (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30);
      bad.push(`${el.tagName.toLowerCase()} "${text}" ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
  }
  return bad;
}

// In-page, admin at 1280px only (docs/42 §1): scroll the page 600px, then
// every side-nav group toggle, and the nav's filter box, must be the element
// actually hit — at its centre and just inside its top and bottom edges.
// This is the bug the sticky public header caused: after a scroll it sat
// over the top of the sticky nav and swallowed the clicks, and no overflow
// or size check could see it. (Measured on the old CSS: the filter box and
// the top of the first toggle were under the header, its centre was not —
// a centre-only probe passed a broken build.) Each control is first scrolled
// into view inside the nav's own scroll box, so a long opened group can't
// hide the ones below it. The screen is given room to scroll with a CSSOM
// min-height on `.adm-main` (a style *property*, which the CSP allows; this
// is the harness, not the app) — on `.adm-main`, not `body`, because a
// sticky element can't travel past the bottom of its own grid, so a short
// screen in a tall body would scroll the whole panel away and prove nothing.
function collectCoveredGroupToggles() {
  const main = document.querySelector('.adm-main');
  if (main) main.style.minHeight = `${window.innerHeight + 1200}px`;
  const covered = [];
  const controls = [...document.querySelectorAll('.adm-side .sidenav-filter-input, .adm-side .sidenav-grp-btn')];
  for (const el of controls) {
    // `behavior: 'instant'`: base.css sets `scroll-behavior: smooth`, so a
    // plain scrollTo() could still be animating when the hit-test runs.
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    window.scrollTo({ top: 600, behavior: 'instant' });
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const x = rect.left + rect.width / 2;
    for (const y of [rect.top + 3, rect.top + rect.height / 2, rect.bottom - 3]) {
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || el.contains(hit))) continue;
      const what = hit ? `${hit.tagName.toLowerCase()}${typeof hit.className === 'string' && hit.className ? '.' + hit.className.trim().split(/\s+/).join('.') : ''}` : 'nothing';
      const label = (el.textContent || el.getAttribute('placeholder') || '').trim().slice(0, 30);
      covered.push(`"${label}" at (${Math.round(x)},${Math.round(y)}) hits ${what}`);
      break;
    }
  }
  if (main) main.style.minHeight = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  return { count: controls.length, covered };
}

// In-page, admin at desktop widths (doc 46 D3): every admin nav row sits
// inside the nav's content box, horizontally, within 1px — the old active
// pill ran past the search box's edge and under the scrollbar. Rows in the
// scroller are measured against the scroller's client box (excluding the
// scrollbar gutter, on the left in RTL); the search box against the nav's.
function collectNavRowsOutside() {
  const bad = [];
  const nav = document.querySelector('.adm-side .sidenav-adm');
  if (!nav) return ['no .sidenav-adm in .adm-side'];
  const box = (el) => {
    const r = el.getBoundingClientRect();
    const left = r.left + el.clientLeft;
    return { left, right: left + el.clientWidth };
  };
  const check = (container, rows) => {
    const c = box(container);
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < c.left - 1 || r.right > c.right + 1) {
        const label = (row.textContent || row.getAttribute('placeholder') || '').trim().slice(0, 30);
        bad.push(`"${label}" [${Math.round(r.left)}–${Math.round(r.right)}] outside [${Math.round(c.left)}–${Math.round(c.right)}]`);
      }
    }
  };
  check(nav, nav.querySelectorAll('.sidenav-filter-input'));
  const scroller = nav.querySelector('.nv-scroll');
  if (scroller) check(scroller, scroller.querySelectorAll('.sidenav-grp-btn, .nv-link'));
  return bad.slice(0, 15);
}

// In-page, admin below 1000px (doc 50 §8.2): on arrival the drawer is closed —
// not shown, no scrim, nothing inert, the body not scroll-locked, and the
// menu button says so.
function collectDrawerOpenByDefault() {
  const bad = [];
  const side = document.querySelector('.adm-side');
  if (!side) return ['no .adm-side'];
  const r = side.getBoundingClientRect();
  if (side.classList.contains('open') || (r.width > 0 && r.height > 0 && getComputedStyle(side).display !== 'none')) bad.push('.adm-side is showing');
  if (document.querySelector('.adm-side-scrim.open')) bad.push('the scrim is showing');
  for (const sel of ['.adm-main', '.adm-bar']) if (document.querySelector(sel)?.hasAttribute('inert')) bad.push(`${sel} is inert`);
  if (document.body.classList.contains('adm-lock')) bad.push('the body is scroll-locked');
  const btn = document.querySelector('.adm-bar-btn');
  if (btn && btn.getAttribute('aria-expanded') !== 'false') bad.push(`.adm-bar-btn aria-expanded=${btn.getAttribute('aria-expanded')}`);
  return bad;
}

// In-page, admin at touch sizes (doc 50 §8.3): every visible nav row — links,
// group headings, the foot's account/logout rows — at least 40px tall. Below
// 1000px the nav lives in the closed drawer, so this opens it (the menu
// button), measures, and closes it again with Esc.
async function collectShortNavItems() {
  const MIN_TAP = 40;
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const btn = document.querySelector('.adm-bar-btn');
  const opened = !!btn && btn.getClientRects().length > 0 && getComputedStyle(btn).display !== 'none';
  if (opened) {
    btn.click();
    await frame();
  }
  const bad = [];
  const rows = document.querySelectorAll('.adm-side .nv-link, .adm-side .sidenav-grp-btn, .adm-side .adm-foot-row');
  let seen = 0;
  for (const el of rows) {
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    seen++;
    if (rect.height < MIN_TAP - 0.5) bad.push(`"${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(rect.height * 10) / 10}px tall`);
  }
  if (!seen) bad.push('no visible nav rows to measure');
  if (opened) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await frame();
  }
  return bad.slice(0, 15);
}

// In-page, admin from 1000px (doc 50 §8.1): the sidebar scrolls on its own.
// The screen gets room to scroll (a CSSOM min-height on `.adm-main`, as in
// collectCoveredGroupToggles) and is scrolled past the header, so the sidebar
// is stuck under the bar. Then (a) the nav list scrolled to its bottom must
// leave window.scrollY where it was — and the list must be the one that
// scrolled, and contain its overscroll so a wheel at its end can't chain to
// the page; (b) scrolling the page must leave the sidebar's top where it was.
async function collectScrollCoupling() {
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const bad = [];
  const side = document.querySelector('.adm-side');
  const list = document.querySelector('.adm-side .nv-scroll');
  const main = document.querySelector('.adm-main');
  if (!side || !list || !main) return ['no .adm-side / .nv-scroll / .adm-main'];
  main.style.minHeight = `${window.innerHeight + 1500}px`;
  try {
    window.scrollTo({ top: 400, behavior: 'instant' });
    await frame();
    const y0 = window.scrollY;
    const listStyle = getComputedStyle(list);
    if (listStyle.overflowY !== 'auto' && listStyle.overflowY !== 'scroll') bad.push(`nav list overflow-y is ${listStyle.overflowY}, not auto`);
    if (listStyle.overscrollBehaviorY !== 'contain') bad.push(`nav list overscroll-behavior-y is ${listStyle.overscrollBehaviorY}, not contain`);
    list.scrollTop = list.scrollHeight;
    await frame();
    if (list.scrollHeight > list.clientHeight + 1 && list.scrollTop === 0) bad.push('the nav list did not scroll');
    if (Math.abs(window.scrollY - y0) > 1) bad.push(`scrolling the nav list moved the page: scrollY ${y0} → ${window.scrollY}`);
    const bar = document.querySelector('.adm-bar')?.getBoundingClientRect();
    const top0 = side.getBoundingClientRect().top;
    if (bar && Math.abs(top0 - bar.bottom) > 1.5) bad.push(`sidebar top ${Math.round(top0)} is not under the bar (bottom ${Math.round(bar.bottom)})`);
    window.scrollTo({ top: 1000, behavior: 'instant' });
    await frame();
    const top1 = side.getBoundingClientRect().top;
    if (window.scrollY < 900) bad.push(`the page did not scroll (scrollY ${window.scrollY})`);
    if (Math.abs(top1 - top0) > 1) bad.push(`scrolling the page moved the sidebar: top ${Math.round(top0)} → ${Math.round(top1)}`);
    if (Math.abs(side.getBoundingClientRect().bottom - window.innerHeight) > 1.5) bad.push(`sidebar bottom ${Math.round(side.getBoundingClientRect().bottom)} ≠ viewport ${window.innerHeight}`);
  } finally {
    list.scrollTop = 0;
    main.style.minHeight = '';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return bad;
}

// In-page, every size: no visible <img> that the browser tried to load and
// got nothing back from (doc 46 C1 — the broken-image icon or bare alt text
// production showed for fixture rows whose files are gone). `currentSrc`
// set means it actually started; a lazy image below the fold that hasn't
// started yet can report `complete` with a zero width and is not a failure.
function collectBrokenImages() {
  const bad = [];
  for (const img of document.querySelectorAll('img')) {
    if (typeof img.checkVisibility === 'function' && !img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (img.currentSrc && img.complete && img.naturalWidth === 0) {
      bad.push(`${img.currentSrc.replace(location.origin, '')} alt="${(img.alt || '').slice(0, 30)}"`);
    }
  }
  return bad.slice(0, 15);
}

// In-page, touch sizes only: footer links (columns and language chips —
// W5) under 40px tall (doc 48).
// collectUndersizedTargets skips the whole footer, which let a cascade-order
// bug keep these at 35px unnoticed. Height only: they are full-width text
// links, so their width is the column's, not a tap-target concern.
function collectShortFooterLinks() {
  const MIN_TAP = 40;
  const bad = [];
  for (const a of document.querySelectorAll('footer .foot-grid a[href], footer .foot-langs a[href]')) {
    if (typeof a.checkVisibility === 'function' && !a.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const rect = a.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.height < MIN_TAP) bad.push(`a "${(a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(rect.height * 10) / 10}px tall`);
  }
  return bad.slice(0, 15);
}

// In-page, touch sizes only: text fields under 16px. iOS Safari zooms the
// whole page into a focused field whose font is smaller, and doesn't zoom
// back out (docs/42 Phase 3 — the admin nav filter and the markdown editor
// were both 14px).
function collectSmallInputFonts() {
  const MIN = 16;
  const NOT_TEXT = new Set(['checkbox', 'radio', 'range', 'file', 'hidden', 'submit', 'button', 'reset', 'color', 'image']);
  const bad = [];
  for (const el of document.querySelectorAll('input, textarea, select')) {
    if (el.tagName === 'INPUT' && NOT_TEXT.has((el.getAttribute('type') || 'text').toLowerCase())) continue;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < MIN) {
      const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
      const name = el.getAttribute('name') || el.getAttribute('placeholder') || el.getAttribute('aria-label') || '';
      bad.push(`${el.tagName.toLowerCase()}${cls} "${name.slice(0, 30)}" ${size}px`);
    }
  }
  return bad;
}

// In-page, every size: no interactive element sits under the sticky public
// header (`.hdr`) or the admin phone bar (`.adm-bar`). Two passes, because
// "under the header" is only a bug when scrolling can't fix it:
//   1. unscrolled — nothing at all may be under a bar;
//   2. scrolled 400px — only elements inside a sticky/fixed box that is
//      actually stuck right now. Ordinary content scrolls under the header by
//      design; a stuck box stays there, which is exactly how the admin side
//      nav lost its clicks (docs/42 §1b).
// Probed just inside the top edge and at the centre. The bars themselves,
// the phone menu, open dialogs and the skip link are overlays, not victims.
function collectHeaderCovered() {
  const INTERACTIVE = 'a[href], button, input, select, textarea, summary';
  const OVERLAY = '.hdr, .adm-bar, .mnav, .modal, .sr, .adm-side-scrim';
  const bad = [];
  const describe = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    const text = (el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return `${el.tagName.toLowerCase()}${cls} "${text}"`;
  };
  const isVisible = (el) => (typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true);
  const stuckAncestor = (el) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.position === 'fixed') return a;
      if (cs.position === 'sticky') {
        const top = parseFloat(cs.top);
        if (!Number.isNaN(top) && Math.abs(a.getBoundingClientRect().top - top) < 2) return a;
      }
    }
    return null;
  };
  // A point its own scroll box clips away (a nav row scrolled out of the
  // sidebar's list) isn't on screen at all, so nothing can cover it: the
  // list scrolls, same as ordinary content scrolling under the header.
  const clipped = (el, x, y) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).overflowY === 'visible') continue;
      const box = a.getBoundingClientRect();
      if (y < box.top || y > box.bottom || x < box.left || x > box.right) return true;
    }
    return false;
  };
  const probe = (el, pass) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const x = r.left + r.width / 2;
    if (x < 0 || x > window.innerWidth) return;
    for (const y of [r.top + 3, r.top + r.height / 2]) {
      if (y < 0 || y > window.innerHeight || clipped(el, x, y)) continue;
      const bar = document.elementFromPoint(x, y)?.closest('.hdr, .adm-bar');
      if (bar) {
        bad.push(`${pass}: ${describe(el)} at (${Math.round(x)},${Math.round(y)}) is under .${bar.classList[0]}`);
        return;
      }
    }
  };
  const candidates = [...document.querySelectorAll(INTERACTIVE)].filter((el) => !el.closest(OVERLAY) && isVisible(el));
  window.scrollTo({ top: 0, behavior: 'instant' });
  for (const el of candidates) probe(el, 'top');
  window.scrollTo({ top: 400, behavior: 'instant' });
  for (const el of candidates) if (stuckAncestor(el)) probe(el, 'scrolled');
  window.scrollTo({ top: 0, behavior: 'instant' });
  return bad.slice(0, 15);
}

// In-page, every size and both themes (docs/42 Phase 4): WCAG AA contrast
// for every piece of visible text — 4.5:1, or 3:1 for large text (≥ 24px,
// or ≥ 18.66px bold). Strict: any pair under the line fails the run, with
// no allowlist. The foreground is the computed colour, faded by any
// ancestor opacity; the background is every ancestor's background-color
// composited from the page up. Background *images* are not sampled (text
// over photos here always sits on its own solid badge). Disabled controls
// are exempt, as WCAG exempts them; hidden and aria-hidden text is skipped.
// Doc 50 §7.4 ("hdrFit"): the public header's row fits its width — no
// horizontal overflow, the desktop nav on one line with no item wrapping,
// and the logo and every action (theme, language, store, burger) inside the
// row. Self-contained: runs inside page.evaluate.
function collectHeaderFit() {
  const out = [];
  const wrap = document.querySelector('.hdr .wrap');
  if (!wrap) return out;
  if (wrap.scrollWidth > wrap.clientWidth + 1) out.push(`.hdr .wrap scrollWidth ${wrap.scrollWidth} > clientWidth ${wrap.clientWidth}`);
  const nav = wrap.querySelector('.nav');
  if (nav && getComputedStyle(nav).display !== 'none') {
    const items = Array.from(nav.querySelectorAll(':scope > a, :scope > .dd > button'));
    const tops = new Set(items.map((el) => Math.round(el.getBoundingClientRect().top)));
    if (tops.size > 1) out.push(`nav items sit on ${tops.size} lines`);
    for (const el of items) {
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
      if (el.getBoundingClientRect().height > lh * 1.6 + 24) out.push(`nav item wraps: "${el.textContent.trim()}"`);
    }
  }
  const box = wrap.getBoundingClientRect();
  for (const el of wrap.querySelectorAll(':scope > .logo-link, .acts > *')) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    if (r.left < box.left - 1 || r.right > box.right + 1) out.push(`outside the header row: ${el.tagName.toLowerCase()}.${String(el.className).trim().replace(/\s+/g, '.')}`);
  }
  return out;
}

// Doc 50 §3.2: a heading never clips — long Arabic names and titles wrap.
// Line-clamped headings (news cards: -webkit-line-clamp) are clipped by
// design and skipped.
function collectClippedHeadings() {
  const out = [];
  for (const h of document.querySelectorAll('h1, h2, h3')) {
    const cs = getComputedStyle(h);
    if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none') continue;
    if (!h.getClientRects().length) continue;
    // Text that doesn't wrap overflows sideways; Arabic glyphs routinely
    // reach a few px past the line box vertically, which is ink, not
    // clipping — so vertical overflow only counts where it is hidden.
    const wide = h.scrollWidth > h.clientWidth + 1;
    const cut = cs.overflowY !== 'visible' && h.scrollHeight > h.clientHeight + 4;
    if (wide || cut) out.push(`${h.tagName.toLowerCase()} "${h.textContent.trim().slice(0, 40)}" ${h.scrollWidth}x${h.scrollHeight} in ${h.clientWidth}x${h.clientHeight}`);
  }
  return out;
}

// Doc 50 §3.3: below 760 the profile's aside (portrait) sits above the
// biography; from 760 beside it.
function collectProfileOrder() {
  const aside = document.querySelector('.mem-profile .mem-aside');
  const main = document.querySelector('.mem-profile .mem-main');
  if (!aside || !main) return [];
  const a = aside.getBoundingClientRect();
  const m = main.getBoundingClientRect();
  if (window.innerWidth < 760) return a.top < m.top ? [] : ['aside is not above the biography'];
  return Math.abs(a.top - m.top) < 2 ? [] : ['aside is not beside the biography'];
}

// Doc 50 §1.5: every <img> carries an alt attribute (empty is fine for a
// decorative image whose title sits next to it; missing is not).
function collectImgNoAlt() {
  return Array.from(document.querySelectorAll('img:not([alt])')).map((img) => {
    const src = img.getAttribute('src') || '';
    return `img without alt: ${src.slice(0, 80)}`;
  });
}

// Doc 50 §7.4: the store button stays a full tap target at touch sizes.
function collectSmallStoreBtn() {
  const el = document.querySelector('.hdr .store-btn');
  if (!el) return ['no .store-btn in the header'];
  const r = el.getBoundingClientRect();
  return r.width < 40 || r.height < 40 ? [`.store-btn is ${Math.round(r.width)}x${Math.round(r.height)}`] : [];
}

function collectLowContrast() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, under) => {
    const a = top.a + under.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (k) => (top[k] * top.a + under[k] * under.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };
  const lum = (c) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const canvas = parse(getComputedStyle(document.documentElement).backgroundColor);
  const page = canvas && canvas.a > 0 ? canvas : parse(getComputedStyle(document.body).backgroundColor);
  const base = page && page.a > 0 ? { ...page, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  const backgroundOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const bg = parse(getComputedStyle(e).backgroundColor);
      if (bg && bg.a > 0) {
        layers.push(bg);
        if (bg.a >= 1) break;
      }
    }
    let c = base;
    for (let i = layers.length - 1; i >= 0; i--) c = over(layers[i], c);
    return c;
  };
  const bad = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('.sr, [aria-hidden="true"], script, style, noscript, option')) continue;
    if (el.closest('[disabled], [aria-disabled="true"], .disabled')) continue;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    if (!fg) continue;
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
    const bg = backgroundOf(el);
    const text = over({ ...fg, a: fg.a * opacity }, bg);
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const r = ratio(text, bg);
    if (r < need - 0.005) {
      const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
      const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      bad.push(`${r.toFixed(2)}:1 < ${need} — ${el.tagName.toLowerCase()}${cls} "${node.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}" ${hex(text)} on ${hex(bg)}`);
      if (bad.length >= 15) break;
    }
  }
  return bad;
}

// In-page, every size: some way to navigate is on screen. Public pages have
// the header nav (≥ 1000px) or the burger (below). The admin hides the
// public burger (one menu, not two) and replaces it with `.adm-bar` — which
// used to stop at 940px while the header nav only starts at 1000px, so from
// 940 to 999px the admin showed no navigation at all (docs/42 Phase 3, the
// reason 960px is on the width list).
function collectMissingNav(area) {
  const shown = (sel) => [...document.querySelectorAll(sel)].some((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
  const ok = area === 'admin' ? shown('.hdr .nav') || shown('.adm-bar') : shown('.hdr .nav') || shown('.hdr .burger');
  return ok ? null : area === 'admin' ? 'neither the header nav nor the admin bar is shown' : 'neither the header nav nor the burger is shown';
}

async function checkRoute(context, area, route, viewport, theme) {
  const routePath = route.path;
  const page = await context.newPage();
  const url = new URL(routePath, BASE_URL).toString();
  const failures = [];
  let status = null;

  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    status = response ? response.status() : null;

    const isLoginRedirect = () => area === 'admin' && /\/admin\/login(\?|$)/.test(page.url());
    // Doc 52 gate: an account flagged must_change_password is sent to the
    // change-password form from every other admin page — the run would then
    // scan that one form over and over and look green.
    const isForcedPasswordChange = () =>
      area === 'admin' && routePath.split('?')[0] !== '/admin/account/password' && /\/admin\/account\/password(\?|$)/.test(page.url());
    if (isLoginRedirect()) {
      failures.push({ type: 'auth', message: `ADMIN_STATE expired or missing — redirected to ${page.url()}` });
      return { area, route: route.label, viewport: viewport.name, theme, status, failures };
    }

    // `networkidle` is a best-effort settle, not a gate: under `ng serve`
    // the Vite HMR websocket is a standing connection, and depending on
    // the Playwright/Chromium build that can keep "networkidle" from ever
    // firing. Capped at 8s and swallowed on timeout so one page's warm
    // dev-server socket can't stall the whole run.
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => (document.fonts ? document.fonts.ready : true)).catch(() => {});
    await page.waitForTimeout(150); // one more layout/paint pass after fonts settle

    // Re-check for a login redirect after settling, not just right after
    // goto(): admin-session-expired.interceptor.ts's own redirect fires
    // only once a later API call comes back 401, which can land anywhere
    // in the networkidle/fonts/timeout window above -- found live, a
    // session that expired mid-run otherwise got scanned as if it were
    // the real admin page, misreporting the login screen's own "نسيت كلمة
    // المرور؟" link as a tap-target bug on /admin.
    if (isLoginRedirect()) {
      failures.push({ type: 'auth', message: `ADMIN_STATE expired mid-check — redirected to ${page.url()}` });
      return { area, route: route.label, viewport: viewport.name, theme, status, failures };
    }
    if (isForcedPasswordChange()) {
      failures.push({ type: 'auth', message: `the account must change its password first — redirected to ${page.url()}` });
      return { area, route: route.label, viewport: viewport.name, theme, status, failures };
    }

    if (route.open) {
      await page.click(route.open, { timeout: 5000 });
      if (route.waitFor) await page.waitForSelector(route.waitFor, { timeout: 5000 });
      await page.waitForTimeout(200);
    }

    const overflow = await page.evaluate(collectOverflow);
    if (overflow.overflowing) {
      failures.push({ type: 'overflow', offenders: overflow.offenders });
    }

    if (area === 'public') {
      const unfit = await page.evaluate(collectHeaderFit);
      if (unfit.length) failures.push({ type: 'hdr-fit', items: unfit });
      if (viewport.touch) {
        const smallStore = await page.evaluate(collectSmallStoreBtn);
        if (smallStore.length) failures.push({ type: 'store-btn', items: smallStore });
      }
    }

    if (viewport.touch) {
      const undersized = await page.evaluate(collectUndersizedTargets);
      if (undersized.length) {
        failures.push({ type: 'tap-target', items: undersized });
      }
      const shortFooter = await page.evaluate(collectShortFooterLinks);
      if (shortFooter.length) {
        failures.push({ type: 'footer-link', items: shortFooter });
      }
      const smallFonts = await page.evaluate(collectSmallInputFonts);
      if (smallFonts.length) {
        failures.push({ type: 'input-font', items: smallFonts });
      }
    }

    const lowContrast = await page.evaluate(collectLowContrast);
    if (lowContrast.length) failures.push({ type: 'contrast', items: lowContrast });

    const order = await page.evaluate(collectProfileOrder);
    if (order.length) failures.push({ type: 'profile-order', items: order });

    const clipped = await page.evaluate(collectClippedHeadings);
    if (clipped.length) failures.push({ type: 'clip', items: clipped });

    const noAlt = await page.evaluate(collectImgNoAlt);
    if (noAlt.length) failures.push({ type: 'img-alt', items: noAlt });

    const broken = await page.evaluate(collectBrokenImages);
    if (broken.length) failures.push({ type: 'broken-img', items: broken });

    const missingNav = await page.evaluate(collectMissingNav, area);
    if (missingNav) failures.push({ type: 'no-nav', message: missingNav });

    // With a dialog open the page behind it is inert and scroll-locked, so
    // the header pass would only measure the backdrop.
    if (!route.open) {
      const covered = await page.evaluate(collectHeaderCovered);
      if (covered.length) {
        failures.push({ type: 'header-hit', items: covered });
      }
    }

    if (area === 'admin' && viewport.context.viewport.width >= 1000 && !route.open) {
      const outside = await page.evaluate(collectNavRowsOutside);
      if (outside.length) failures.push({ type: 'nav-rows', items: outside });
    }

    const adminWidth = viewport.context.viewport.width;
    if (area === 'admin' && adminWidth < 1000 && !route.open) {
      const drawer = await page.evaluate(collectDrawerOpenByDefault);
      if (drawer.length) failures.push({ type: 'drawer', items: drawer });
    }
    if (area === 'admin' && viewport.touch && !route.open) {
      const short = await page.evaluate(collectShortNavItems);
      if (short.length) failures.push({ type: 'nav-height', items: short });
    }
    if (area === 'admin' && adminWidth >= 1000 && !route.open) {
      const coupling = await page.evaluate(collectScrollCoupling);
      if (coupling.length) failures.push({ type: 'scroll-coupling', items: coupling });
    }

    if (area === 'admin' && viewport.name === '1280' && !route.open) {
      const toggles = await page.evaluate(collectCoveredGroupToggles);
      if (toggles.count === 0) {
        failures.push({ type: 'hit-test', items: ['no side-nav controls found in .adm-side'] });
      } else if (toggles.covered.length) {
        failures.push({ type: 'hit-test', items: toggles.covered });
      }
    }

    const shotPath = path.join(OUT_DIR, viewport.name, theme, `${area}-${slugFor(routePath)}${route.open ? '-' + slugFor(route.label.replace(/^.*\[|\]$/g, '')) : ''}.png`);
    await mkdir(path.dirname(shotPath), { recursive: true });
    await page.screenshot({ path: shotPath, fullPage: true });

    return { area, route: route.label, viewport: viewport.name, theme, status, failures, screenshot: shotPath };
  } catch (err) {
    failures.push({ type: 'error', message: String((err && err.message) || err) });
    return { area, route: route.label, viewport: viewport.name, theme, status, failures };
  } finally {
    await page.close();
  }
}

// docs/42 Phase 4: no flash of the wrong theme on a hard reload. Loads a
// page with every script blocked except public/theme-init.js, so what
// renders is exactly the first paint, before Angular boots — then checks
// the page background against the theme that should be showing, for a
// stored choice against the opposite device setting, and for no choice.
async function checkThemeInit(browser) {
  const cases = [
    { device: 'dark', stored: null, expect: 'dark' },
    { device: 'dark', stored: 'light', expect: 'light' },
    { device: 'light', stored: 'dark', expect: 'dark' },
    { device: 'light', stored: null, expect: 'light' },
  ];
  const failures = [];
  for (const c of cases) {
    const context = await browser.newContext({ colorScheme: c.device });
    if (c.stored) await context.addInitScript((v) => localStorage.setItem('theme', v), c.stored);
    const page = await context.newPage();
    await page.route('**/*.js', (route) => (route.request().url().endsWith('/theme-init.js') ? route.continue() : route.abort()));
    // `load`, not `domcontentloaded`: the stylesheet can still be in flight
    // at DOMContentLoaded, and the body then reads as the browser's white
    // whatever data-theme says (a race seen once in doc 50's E run). The app
    // bundle stays blocked above, so this is still the pre-boot first paint.
    await page.goto(new URL('/ar', BASE_URL).toString(), { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
      return { dark: 0.2126 * r + 0.7152 * g + 0.0722 * b < 128, attr: document.documentElement.getAttribute('data-theme') };
    });
    const shown = got.dark ? 'dark' : 'light';
    const label = `device ${c.device}, stored ${c.stored ?? 'nothing'} → ${shown} (data-theme=${got.attr ?? 'none'})`;
    if (shown !== c.expect) failures.push(`${label}, expected ${c.expect}`);
    else console.log(`  ok   [theme-init] ${label}`);
    await context.close();
  }
  for (const f of failures) console.log(`  FAIL [theme-init] ${f}`);
  return failures;
}

function logResult(result) {
  const label = `[${result.area} ${result.viewport}px ${result.theme}] ${result.route}`;
  if (!result.failures.length) {
    console.log(`  ok   ${label}`);
    return;
  }
  console.log(`  FAIL ${label}`);
  for (const f of result.failures) {
    if (f.type === 'overflow') {
      console.log(`         overflow: ${f.offenders.length} offender(s)`);
      for (const o of f.offenders) console.log(`           - ${o}`);
    } else if (f.type === 'tap-target') {
      console.log(`         ${f.items.length} undersized target(s) (<${MIN_TAP}x${MIN_TAP}):`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'footer-link') {
      console.log(`         ${f.items.length} footer link(s) under ${MIN_TAP}px tall:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'input-font') {
      console.log(`         ${f.items.length} text field(s) under ${MIN_INPUT_FONT}px (iOS zooms in on focus):`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'header-hit') {
      console.log(`         ${f.items.length} element(s) under the sticky header/bar:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'contrast') {
      console.log(`         ${f.items.length} text pair(s) under WCAG AA:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'nav-rows') {
      console.log(`         ${f.items.length} admin nav row(s) outside the nav's content box:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'broken-img') {
      console.log(`         ${f.items.length} broken image(s) (loaded nothing):`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'hdr-fit') {
      console.log(`         header doesn't fit (${f.items.length}):`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'profile-order') {
      for (const t of f.items) console.log(`         member profile: ${t}`);
    } else if (f.type === 'clip') {
      console.log(`         ${f.items.length} clipped heading(s):`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'img-alt') {
      console.log(`         ${f.items.length} image(s) without alt:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'store-btn') {
      for (const t of f.items) console.log(`         store button: ${t}`);
    } else if (f.type === 'no-nav') {
      console.log(`         no navigation on screen: ${f.message}`);
    } else if (f.type === 'hit-test') {
      console.log(`         ${f.items.length} side-nav control(s) covered after scrolling:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'drawer') {
      console.log(`         admin drawer not closed on arrival:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'nav-height') {
      console.log(`         ${f.items.length} admin nav row(s) under ${MIN_TAP}px tall:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'scroll-coupling') {
      console.log(`         admin sidebar and page don't scroll independently:`);
      for (const t of f.items) console.log(`           - ${t}`);
    } else if (f.type === 'auth') {
      console.log(`         ${f.message}`);
    } else {
      console.log(`         ${f.type}: ${f.message}`);
    }
  }
}

function countByType(results, type) {
  return results.filter((r) => r.failures.some((f) => f.type === type)).length;
}

async function runLogin() {
  console.log(`Opening a headed browser at ${new URL('/admin/login', BASE_URL)} — sign in by hand.`);
  console.log('Waiting up to 10 minutes for the URL to leave /admin/login...');
  const browser = await chromium.launch({ headless: false });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(new URL('/admin/login', BASE_URL).toString());
    await page.waitForFunction(() => !location.pathname.startsWith('/admin/login'), null, { timeout: 10 * 60 * 1000 });
    await mkdir(path.dirname(ADMIN_STATE), { recursive: true });
    await context.storageState({ path: ADMIN_STATE });
    console.log(`Saved admin session to ${ADMIN_STATE}. Never commit this file (see .gitignore).`);
  } finally {
    await browser.close();
  }
}

// Non-interactive sign-in for `--admin` when ADMIN_TEST_EMAIL and
// ADMIN_TEST_PASSWORD are set: POST the API's login through BASE_URL (its
// /api proxy, so the session cookie lands on BASE_URL's host), and if that
// fails, fill in the login form. Either way the session is saved to
// ADMIN_STATE; the credentials themselves are never written anywhere.
async function runApiLogin(email, password) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const res = await context.request.post(new URL('/api/v1/admin/auth/login', BASE_URL).toString(), {
      data: { email, password },
      failOnStatusCode: false,
    });
    let ok = res.ok();
    if (!ok) {
      console.warn(`⚠ API sign-in returned ${res.status()} — trying the login form`);
      const page = await context.newPage();
      await page.goto(new URL('/admin/login', BASE_URL).toString(), { waitUntil: 'domcontentloaded' });
      await page.fill('input[type=email]', email);
      await page.fill('input[type=password]', password);
      await page.click('button[type=submit]');
      ok = await page
        .waitForFunction(() => !location.pathname.startsWith('/admin/login'), null, { timeout: 15000 })
        .then(() => true)
        .catch(() => false);
    }
    if (!ok) throw new Error('admin sign-in failed (check ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD)');
    await mkdir(path.dirname(ADMIN_STATE), { recursive: true });
    await context.storageState({ path: ADMIN_STATE });
    console.log(`Signed in as ${email}; session saved to ${ADMIN_STATE}.`);
  } finally {
    await browser.close();
  }
}

async function main() {
  if (doLogin) {
    await runLogin();
    return;
  }

  const runPublic = wantPublic || !wantAdmin;
  const { ADMIN_TEST_EMAIL, ADMIN_TEST_PASSWORD } = process.env;
  if (wantAdmin && ADMIN_TEST_EMAIL && ADMIN_TEST_PASSWORD) await runApiLogin(ADMIN_TEST_EMAIL, ADMIN_TEST_PASSWORD);
  const adminStateExists = existsSync(ADMIN_STATE);
  const runAdmin = wantAdmin || (!wantPublic && adminStateExists);

  if (wantAdmin && !adminStateExists) {
    console.error(`ADMIN_STATE file not found at "${ADMIN_STATE}". Run "node scripts/responsive-check.mjs --login" first, or set ADMIN_TEST_EMAIL/ADMIN_TEST_PASSWORD.`);
    process.exitCode = 1;
    return;
  }

  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const results = [];

  // `--widths=360,1280`: a quicker partial run while fixing one breakpoint.
  const widthArg = args.find((a) => a.startsWith('--widths='));
  const onlyWidths = widthArg ? new Set(widthArg.slice('--widths='.length).split(',')) : null;
  const viewports = VIEWPORTS.filter((v) => !onlyWidths || onlyWidths.has(v.name));
  // AFRICA-FIX: an unknown size used to match nothing and exit 0 with zero
  // checks run (`--widths=375` did exactly that), passing a gate it never ran.
  const unknown = onlyWidths ? [...onlyWidths].filter((w) => !VIEWPORTS.some((v) => v.name === w)) : [];
  if (unknown.length || viewports.length === 0) {
    console.error(`Unknown --widths value(s): ${unknown.join(', ') || '(none matched)'}. Known: ${VIEWPORTS.map((v) => v.name).join(', ')}`);
    process.exit(2);
  }

  const publicRoutes = [...PUBLIC_ROUTES];
  if (runPublic) {
    const meeting = await meetingDetailRoute();
    if (meeting) publicRoutes.splice(publicRoutes.indexOf('/ar/gate'), 0, meeting);
    else console.warn('⚠ no board meeting found through the API — meeting detail page skipped');
    const posts = await beneficiaryPostRoutes();
    if (posts.length) publicRoutes.splice(publicRoutes.indexOf('/ar/__no-such-page__'), 0, ...posts);
    else console.warn('⚠ no published Beneficiaries post found through the API — post page skipped');
    const profiles = await memberProfileRoutes();
    if (profiles.length) publicRoutes.splice(publicRoutes.indexOf('/ar/__no-such-page__'), 0, ...profiles);
    else console.warn('⚠ no published board member found through the API — profile page skipped');
    const news = await newsPostRoutes();
    if (news.length) publicRoutes.splice(publicRoutes.indexOf('/ar/__no-such-page__'), 0, ...news);
    else console.warn('⚠ no published news post found through the API — post page skipped');
    const partners = await partnerRoutes();
    if (partners.length) publicRoutes.splice(publicRoutes.indexOf('/ar/__no-such-page__'), 0, ...partners);
    else console.warn('⚠ no published partner found through the API — partner page skipped');
    const entries = await libraryEntryRoutes();
    if (entries.length > 1) publicRoutes.splice(publicRoutes.indexOf('/ar/__no-such-page__'), 0, ...entries);
    else console.warn('⚠ no published library entry found through the API — item pages skipped');
  }
  // ROUTE_MATCH=<regex>: check only the routes it matches (e.g. the pages a change touched).
  if (process.env.ROUTE_MATCH) {
    const re = new RegExp(process.env.ROUTE_MATCH);
    const keep = publicRoutes.filter((r) => re.test(r));
    publicRoutes.length = 0;
    publicRoutes.push(...keep);
    console.log(`ROUTE_MATCH: ${keep.length} public route(s)`);
  }

  // `reducedMotion: 'reduce'` (review item 8): otherwise scroll-reveal
  // sections can be mid-animation (or not yet triggered) when the full-page
  // screenshot is taken, making a perfectly fine page look blank in the
  // artifact.
  // docs/42 Phase 4: every page in both themes. `colorScheme` emulates the
  // device setting, so dark here is the "follow the device" path — the
  // default for anyone who never touched the toggle.
  const themeArg = args.find((a) => a.startsWith('--themes='));
  const themes = themeArg ? themeArg.slice('--themes='.length).split(',') : ['light', 'dark'];

  const runArea = async (area, routes, extraContext) => {
    for (const theme of themes) {
      for (const viewport of viewports) {
        const context = await browser.newContext({ ...viewport.context, reducedMotion: 'reduce', colorScheme: theme, ...extraContext });
        for (const route of routes.map(normalizeRoute)) {
          const result = await checkRoute(context, area, route, viewport, theme);
          results.push(result);
          logResult(result);
        }
        await context.close();
      }
    }
  };

  let themeInitFailures = [];
  try {
    if (runPublic) {
      console.log(`\nFirst paint, before the app boots (theme-init.js) against ${BASE_URL}`);
      themeInitFailures = await checkThemeInit(browser);
    }
    // Admin first (docs/42 Phase 3: the admin on phones is what the client
    // asked about first).
    if (runAdmin) {
      console.log(`\nAdmin routes against ${BASE_URL} (ADMIN_STATE=${ADMIN_STATE})`);
      const re = process.env.ROUTE_MATCH ? new RegExp(process.env.ROUTE_MATCH) : null;
      const adminRoutes = re ? ADMIN_ROUTES.filter((r) => re.test(typeof r === 'string' ? r : r.path)) : ADMIN_ROUTES;
      await runArea('admin', adminRoutes, { storageState: ADMIN_STATE });
    }
    if (runPublic) {
      console.log(`\nPublic routes against ${BASE_URL}`);
      await runArea('public', publicRoutes, {});
    }
  } finally {
    await browser.close();
  }

  const summary = {
    baseUrl: BASE_URL,
    generatedAt: new Date().toISOString(),
    ranPublic: runPublic,
    ranAdmin: runAdmin,
    viewports: viewports.map((v) => v.name),
    themes,
    totalChecks: results.length,
    overflowFailures: countByType(results, 'overflow'),
    tapTargetFailures: countByType(results, 'tap-target'),
    footerLinkFailures: countByType(results, 'footer-link'),
    inputFontFailures: countByType(results, 'input-font'),
    headerHitFailures: countByType(results, 'header-hit'),
    noNavFailures: countByType(results, 'no-nav'),
    headerFitFailures: countByType(results, 'hdr-fit'),
    storeBtnFailures: countByType(results, 'store-btn'),
    imgAltFailures: countByType(results, 'img-alt'),
    clipFailures: countByType(results, 'clip'),
    profileOrderFailures: countByType(results, 'profile-order'),
    contrastFailures: countByType(results, 'contrast'),
    brokenImageFailures: countByType(results, 'broken-img'),
    themeInitFailures,
    hitTestFailures: countByType(results, 'hit-test'),
    navRowFailures: countByType(results, 'nav-rows'),
    drawerFailures: countByType(results, 'drawer'),
    navHeightFailures: countByType(results, 'nav-height'),
    scrollCouplingFailures: countByType(results, 'scroll-coupling'),
    authFailures: countByType(results, 'auth'),
    errorFailures: countByType(results, 'error'),
    results,
  };
  const summaryPath = path.join(OUT_DIR, 'summary.json');
  await writeFile(summaryPath, JSON.stringify(summary, null, 2));

  console.log(`\nOverflow failures: ${summary.overflowFailures}`);
  console.log(`Undersized tap targets (touch sizes): ${summary.tapTargetFailures}`);
  console.log(`Footer links under ${MIN_TAP}px tall (touch sizes): ${summary.footerLinkFailures}`);
  console.log(`Text fields under ${MIN_INPUT_FONT}px (touch sizes): ${summary.inputFontFailures}`);
  console.log(`Elements under the sticky header/bar: ${summary.headerHitFailures}`);
  console.log(`Pages with no navigation on screen: ${summary.noNavFailures}`);
  console.log(`Pages whose header row does not fit (doc 50 hdrFit): ${summary.headerFitFailures}`);
  console.log(`Store button under 40x40 (touch sizes): ${summary.storeBtnFailures}`);
  console.log(`Pages with text under WCAG AA contrast: ${summary.contrastFailures}`);
  console.log(`Pages with a broken image: ${summary.brokenImageFailures}`);
  console.log(`Pages with an img without alt (doc 50 §1.5): ${summary.imgAltFailures}`);
  console.log(`Pages with a clipped heading (doc 50 §3.2): ${summary.clipFailures}`);
  console.log(`Member profiles with the aside out of place (doc 50 §3.3): ${summary.profileOrderFailures}`);
  if (summary.ranPublic) console.log(`Wrong theme on first paint: ${themeInitFailures.length}`);
  if (summary.ranAdmin) console.log(`Covered side-nav controls (admin 1280px, scrolled): ${summary.hitTestFailures}`);
  if (summary.ranAdmin) console.log(`Admin nav rows outside the nav (desktop): ${summary.navRowFailures}`);
  if (summary.ranAdmin) console.log(`Admin drawer open on arrival (<1000px): ${summary.drawerFailures}`);
  if (summary.ranAdmin) console.log(`Admin nav rows under ${MIN_TAP}px tall (touch sizes): ${summary.navHeightFailures}`);
  if (summary.ranAdmin) console.log(`Admin sidebar/page scroll coupling (≥1000px): ${summary.scrollCouplingFailures}`);
  if (summary.authFailures) console.log(`Auth failures (ADMIN_STATE expired?): ${summary.authFailures}`);
  if (summary.errorFailures) console.log(`Errors: ${summary.errorFailures}`);
  console.log(`Summary: ${summaryPath}`);

  const hasFailure = results.some((r) => r.failures.length > 0) || themeInitFailures.length > 0;
  process.exitCode = hasFailure ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
