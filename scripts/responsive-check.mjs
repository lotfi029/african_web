#!/usr/bin/env node
/**
 * Responsive/tap-target regression check (docs/39-ui-ux-review-and-plan.md
 * §3 item 17, promoted to docs/40-ui-ux-pass-2-prompt.md S0.4 — build the
 * safety net before changing anything). Renders every public route, and
 * every admin route given a saved session, at 375×812 (mobile+touch),
 * 768×1024 and 1280×800, and fails (exit 1) on:
 *
 *   - horizontal overflow (`documentElement.scrollWidth` past the
 *     viewport), listing the offending elements;
 *   - at 375px only, interactive elements smaller than 40×40 that are
 *     actually visible.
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
 *   npm run check:responsive -- --login        # open a headed browser, sign
 *                                               # in by hand, save ADMIN_STATE
 *
 * Env:
 *   BASE_URL     default http://localhost:4200
 *   ADMIN_STATE  default .auth/admin-state.json — a Playwright storageState
 *                file. Never commit it (see .gitignore) and never put
 *                credentials in this file: `--login` is the only way it's
 *                produced, and it's a human clicking "sign in".
 */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = process.env.BASE_URL || 'http://localhost:4200';
const ADMIN_STATE = process.env.ADMIN_STATE || '.auth/admin-state.json';
const OUT_DIR = 'tmp/responsive';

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
  '/ar/library/videos',
  '/ar/library/podcasts',
  '/ar/library/images',
  '/ar/governance/assembly-members',
  '/ar/governance/board-members',
  '/ar/governance/assembly-meetings',
  '/ar/governance/board-meetings',
  '/ar/governance/plans',
  '/ar/governance/reports',
  '/ar/governance/policies',
  '/ar/governance/governance',
  '/ar/gate',
  '/ar/__no-such-page__',
];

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
  '/admin/governance/members',
  '/admin/governance/meetings',
  '/admin/governance/plans',
  '/admin/governance/reports',
  '/admin/governance/govdocs',
];

const VIEWPORTS = [
  // isMobile+hasTouch is a Chromium-only context option (device
  // emulation), not just a viewport size — it's what makes the phone menu
  // etc. behave as a touch UI rather than a narrowed desktop window.
  { name: '375', context: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  { name: '768', context: { viewport: { width: 768, height: 1024 } } },
  { name: '1280', context: { viewport: { width: 1280, height: 800 } } },
];

const MIN_TAP = 40;

function slugFor(routePath) {
  return routePath.replace(/^\//, '').replace(/\//g, '-') || 'root';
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

// In-page, 375px only: every visible interactive element under 40×40.
// Excluded, per S0.4: the skip link (`.sr` — off-screen until focused, so
// its layout box is meaningless as a tap target), inline text links inside
// CMS-authored `.prose` blocks (governance meeting resolutions, news
// bodies — real anchors, but prose text links were never meant to be
// thumb-sized), and footer links (a deliberately dense link list, plan
// 39's own footer item is about link *columns*, not target size).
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

async function checkRoute(context, area, routePath, viewport) {
  const page = await context.newPage();
  const url = new URL(routePath, BASE_URL).toString();
  const failures = [];
  let status = null;

  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    status = response ? response.status() : null;

    const isLoginRedirect = () => area === 'admin' && /\/admin\/login(\?|$)/.test(page.url());
    if (isLoginRedirect()) {
      failures.push({ type: 'auth', message: `ADMIN_STATE expired or missing — redirected to ${page.url()}` });
      return { area, route: routePath, viewport: viewport.name, status, failures };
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
      return { area, route: routePath, viewport: viewport.name, status, failures };
    }

    const overflow = await page.evaluate(collectOverflow);
    if (overflow.overflowing) {
      failures.push({ type: 'overflow', offenders: overflow.offenders });
    }

    if (viewport.name === '375') {
      const undersized = await page.evaluate(collectUndersizedTargets);
      if (undersized.length) {
        failures.push({ type: 'tap-target', items: undersized });
      }
    }

    const shotPath = path.join(OUT_DIR, area, `${slugFor(routePath)}-${viewport.name}.png`);
    await mkdir(path.dirname(shotPath), { recursive: true });
    await page.screenshot({ path: shotPath, fullPage: true });

    return { area, route: routePath, viewport: viewport.name, status, failures, screenshot: shotPath };
  } catch (err) {
    failures.push({ type: 'error', message: String((err && err.message) || err) });
    return { area, route: routePath, viewport: viewport.name, status, failures };
  } finally {
    await page.close();
  }
}

function logResult(result) {
  const label = `[${result.area} ${result.viewport}px] ${result.route}`;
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

async function main() {
  if (doLogin) {
    await runLogin();
    return;
  }

  const runPublic = wantPublic || !wantAdmin;
  const adminStateExists = existsSync(ADMIN_STATE);
  const runAdmin = wantAdmin || (!wantPublic && adminStateExists);

  if (wantAdmin && !adminStateExists) {
    console.error(`ADMIN_STATE file not found at "${ADMIN_STATE}". Run "node scripts/responsive-check.mjs --login" first.`);
    process.exitCode = 1;
    return;
  }

  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const results = [];

  try {
    if (runPublic) {
      console.log(`\nPublic routes against ${BASE_URL}`);
      for (const viewport of VIEWPORTS) {
        // `reducedMotion: 'reduce'` (review item 8): otherwise scroll-reveal
        // sections can be mid-animation (or not yet triggered) when the
        // full-page screenshot is taken, making a perfectly fine page look
        // blank in the artifact.
        const context = await browser.newContext({ ...viewport.context, reducedMotion: 'reduce' });
        for (const route of PUBLIC_ROUTES) {
          const result = await checkRoute(context, 'public', route, viewport);
          results.push(result);
          logResult(result);
        }
        await context.close();
      }
    }

    if (runAdmin) {
      console.log(`\nAdmin routes against ${BASE_URL} (ADMIN_STATE=${ADMIN_STATE})`);
      for (const viewport of VIEWPORTS) {
        const context = await browser.newContext({ ...viewport.context, reducedMotion: 'reduce', storageState: ADMIN_STATE });
        for (const route of ADMIN_ROUTES) {
          const result = await checkRoute(context, 'admin', route, viewport);
          results.push(result);
          logResult(result);
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const summary = {
    baseUrl: BASE_URL,
    generatedAt: new Date().toISOString(),
    ranPublic: runPublic,
    ranAdmin: runAdmin,
    totalChecks: results.length,
    overflowFailures: countByType(results, 'overflow'),
    tapTargetFailures: countByType(results, 'tap-target'),
    authFailures: countByType(results, 'auth'),
    errorFailures: countByType(results, 'error'),
    results,
  };
  const summaryPath = path.join(OUT_DIR, 'summary.json');
  await writeFile(summaryPath, JSON.stringify(summary, null, 2));

  console.log(`\nOverflow failures: ${summary.overflowFailures}`);
  console.log(`Undersized tap targets (375px): ${summary.tapTargetFailures}`);
  if (summary.authFailures) console.log(`Auth failures (ADMIN_STATE expired?): ${summary.authFailures}`);
  if (summary.errorFailures) console.log(`Errors: ${summary.errorFailures}`);
  console.log(`Summary: ${summaryPath}`);

  const hasFailure = results.some((r) => r.failures.length > 0);
  process.exitCode = hasFailure ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
