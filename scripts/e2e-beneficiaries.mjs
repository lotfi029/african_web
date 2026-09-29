#!/usr/bin/env node
/**
 * docs/42 "Tests and QA" — the Beneficiaries end-to-end script, automated as
 * far as it goes (docs/44 Phase 5 acceptance). Runs against the SSR build
 * (`npm run build && API_ORIGIN=http://localhost:3900 npm run
 * serve:ssr:african-web`) talking to a LOCAL API — never production.
 *
 * Per combination of locale (ar, en) × theme (light, dark) × width (390,
 * 1280), with a fresh post each time:
 *
 *   admin      create a post (rating, country, programme, text) → the editor
 *              stays open after the first save → attach 3 images + 1 PDF →
 *              reorder → preview the draft (?preview= in a new tab) → publish
 *   anonymous  the card on the list → the post page → the lightbox (arrow
 *              key in reading direction, counter, Escape, focus back on the
 *              thumbnail) → View ↗ through the SSR server: Content-
 *              Disposition inline and *no* Content-Security-Policy →
 *              Download: attachment → share links
 *   admin      rename the slug *while published* (the API only records a
 *              redirect for a published post) → the old /<locale>/
 *              beneficiaries/<old> 301s to the new one
 *   admin      unpublish → the page answers 404
 *
 * The picker attaches files the seed script uploaded (dev-seed-1..3.png and
 * dev-seed-certificate.pdf): run scripts/dev-seed-beneficiaries.mjs first.
 * Each run's post is deleted at the end; the redirect rows stay (harmless).
 *
 * Env: BASE_URL (default http://localhost:4000; must be local), ADMIN_EMAIL /
 * ADMIN_PASSWORD (a local throwaway admin; ADMIN_TEST_* work too).
 * Options: --locales=ar --themes=dark --widths=390 to run a subset.
 * Screenshots: tmp/e2e/<locale>-<theme>-<width>/ (git-ignored).
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = process.env.BASE_URL || 'http://localhost:4000';
const EMAIL = process.env.ADMIN_EMAIL || process.env.ADMIN_TEST_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD || process.env.ADMIN_TEST_PASSWORD;
const args = process.argv.slice(2);
const pick = (name, all) => {
  const a = args.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3).split(',') : all;
};
const LOCALES = pick('locales', ['ar', 'en']);
const THEMES = pick('themes', ['light', 'dark']);
const WIDTHS = pick('widths', ['390', '1280']).map(Number);
const IMAGES = ['dev-seed-1.png', 'dev-seed-2.png', 'dev-seed-3.png'];
const PDF = 'dev-seed-certificate.pdf';

if (!['localhost', '127.0.0.1'].includes(new URL(BASE_URL).hostname)) {
  console.error(`Refusing to run against ${BASE_URL}: local only.`);
  process.exit(1);
}
if (!EMAIL || !PASSWORD) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (a local throwaway admin).');
  process.exit(1);
}

let failures = 0;
function check(ok, label, detail = '') {
  if (ok) console.log(`    ✓ ${label}`);
  else {
    failures++;
    console.log(`    ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
  return ok;
}

const viewportFor = (width) =>
  width < 760
    ? { viewport: { width, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width, height: 900 } };

async function signIn(page) {
  await page.goto(`${BASE_URL}/admin/login`);
  await page.fill('input[type=email]', EMAIL);
  await page.fill('input[type=password]', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/admin/login'), { timeout: 20000 });
}

async function adminApi(page, method, apiPath, body) {
  return page.evaluate(
    async ({ method, apiPath, body }) => {
      const me = await fetch('/api/v1/admin/me', { credentials: 'include' }).then((r) => r.json());
      const res = await fetch(`/api/v1/admin${apiPath}`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, json: text ? JSON.parse(text) : null };
    },
    { method, apiPath, body },
  );
}

async function openEditorFor(page, title) {
  const row = page.locator('.adm-main .panel :is(tr, .row-card)', { hasText: title }).filter({ visible: true }).first();
  await row.locator('button.btn-quiet.xs:not([aria-label])').first().click();
  await page.waitForSelector('.modal.open #f_slug');
}

async function saveEditor(page) {
  const done = page.waitForResponse((r) => /\/api\/v1\/admin\/beneficiaries(\/\d+)?$/.test(new URL(r.url()).pathname) && ['POST', 'PATCH'].includes(r.request().method()));
  await page.click('.modal.open .ed-foot button[type=submit]');
  return done;
}

async function runCombo(browser, locale, theme, width) {
  const combo = `${locale}-${theme}-${width}`;
  const out = path.join('tmp/e2e', combo);
  await mkdir(out, { recursive: true });
  const stamp = Date.now().toString(36);
  const title = locale === 'ar' ? `منشور تجريبي ${combo} ${stamp}` : `E2E post ${combo} ${stamp}`;
  console.log(`\n[${combo}]`);

  const admin = await browser.newContext({ ...viewportFor(width), colorScheme: theme, reducedMotion: 'reduce', storageState: adminState });
  const page = await admin.newPage();
  await page.goto(`${BASE_URL}/admin/beneficiaries`);
  if (locale === 'en') {
    await page.click('.hdr .lang');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
  }

  // ---- create; the editor stays open after the first save -------------
  await page.click('.adm-h .btn-primary');
  await page.waitForSelector('.modal.open #f_titleAr');
  await page.fill('#f_titleAr', title);
  await page.fill('#f_titleEn', `E2E post ${combo} ${stamp}`);
  await page.fill('#f_personNameAr', 'مستفيد الاختبار');
  await page.fill('#f_personNameEn', 'Test Beneficiary');
  await page.fill('#f_countryAr', 'السنغال');
  await page.fill('#f_programmeAr', 'دورة الولوف');
  await page.selectOption('#f_rating', '5');
  await page.fill('#f_bodyAr', 'نص **تجريبي** للمنشور.\n\n- نقطة أولى\n- نقطة ثانية');
  const created = await (await saveEditor(page)).json();
  await page.waitForSelector('.modal.open #f_slug', { timeout: 10000 });
  check(await page.locator('.modal.open').isVisible(), 'the editor stays open after the first save');
  check(created.rating === 5, 'rating is sent as a number (select → transform)', `got ${JSON.stringify(created.rating)}`);
  const id = created.id;
  const oldSlug = await page.inputValue('#f_slug');
  check(!!oldSlug, 'the slug field appears once the post exists', oldSlug);

  // ---- attach 3 images + 1 PDF ------------------------------------------
  for (const file of [...IMAGES, PDF]) {
    await page.click('.modal.open app-adm-attachments .adm-att > button');
    const asset = page.locator(`app-adm-attachments app-asset-picker .modal.open button.masset[title="${file}"]`);
    await asset.waitFor({ timeout: 10000 });
    const attached = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/beneficiaries/${id}/attachments`) && r.request().method() === 'POST');
    await asset.click();
    check((await attached).status() === 201 || (await attached).status() === 200, `attached ${file}`);
    await page.waitForFunction((n) => document.querySelectorAll('.modal.open .adm-att-row').length === n, IMAGES.concat(PDF).indexOf(file) + 1);
  }
  check((await page.textContent('.modal.open .adm-att-n'))?.trim() === '4 / 20', 'the counter reads 4 / 20');
  await page.screenshot({ path: path.join(out, '1-editor-attachments.png') });

  // ---- reorder: move the first attachment down -----------------------------
  const before = (await adminApi(page, 'GET', `/beneficiaries/${id}/attachments`)).json.map((a) => a.id);
  // Pathname, not the URL: the locale interceptor appends ?lang=.
  const reordered = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/beneficiaries/${id}/attachments/reorder`));
  await page.locator('.modal.open .adm-att-row').first().locator('.adm-att-acts button').nth(1).click();
  await reordered;
  await page.waitForTimeout(300);
  const after = (await adminApi(page, 'GET', `/beneficiaries/${id}/attachments`)).json.map((a) => a.id);
  check(after[0] === before[1] && after[1] === before[0], 'reorder swaps the first two attachments', `${before} → ${after}`);

  // ---- preview the draft -------------------------------------------------
  const [preview] = await Promise.all([admin.waitForEvent('page'), page.click('.modal.open .ed-foot-preview')]);
  await preview.waitForURL(/\?preview=/, { timeout: 15000 });
  await preview.waitForSelector('.bn-post, h1');
  check((await preview.textContent('h1'))?.includes(stamp), 'the preview tab shows the unpublished draft', preview.url());
  await preview.close();

  // ---- publish ------------------------------------------------------------
  // By its label: the kernel binds `name` through NgModel, not as an attribute.
  await page.locator('.modal.open label.chk', { hasText: locale === 'ar' ? 'منشور' : 'Published' }).locator('input').check();
  await saveEditor(page);
  await page.waitForSelector('.modal.open', { state: 'detached', timeout: 10000 }).catch(() => {});
  const published = (await adminApi(page, 'GET', `/beneficiaries/${id}`)).json;
  check(published.isPublished === true, 'the post is published');

  // ---- anonymously: card → page → lightbox → PDF → share ------------------
  const anon = await browser.newContext({ ...viewportFor(width), colorScheme: theme, reducedMotion: 'reduce' });
  const pub = await anon.newPage();
  await pub.goto(`${BASE_URL}/${locale}/beneficiaries`);
  const card = pub.locator('.bn-card', { hasText: stamp });
  check((await card.count()) === 1, 'the card is on the list');
  await pub.screenshot({ path: path.join(out, '2-list.png'), fullPage: true });
  await card.click();
  await pub.waitForURL(new RegExp(`/${locale}/beneficiaries/${oldSlug}$`));
  check((await pub.textContent('h1'))?.includes(stamp), 'the card opens the post page');
  check((await pub.locator('.bn-thumb').count()) === 3, 'three image thumbnails');
  check((await pub.locator('.bn-pdf').count()) === 1, 'one PDF row');
  check((await pub.locator('.bn-body strong').count()) === 1, 'the body renders the API’s HTML');
  await pub.screenshot({ path: path.join(out, '3-post.png'), fullPage: true });

  await pub.locator('.bn-thumb').first().click();
  await pub.waitForSelector('.modal.open .bn-lb');
  await pub.waitForTimeout(300);
  await pub.keyboard.press(locale === 'ar' ? 'ArrowLeft' : 'ArrowRight');
  check((await pub.textContent('.modal.open .bn-lb-n'))?.trim() === '2 / 3', `the ${locale === 'ar' ? '←' : '→'} key moves to the next image`);
  await pub.screenshot({ path: path.join(out, '4-lightbox.png') });
  await pub.keyboard.press('Escape');
  await pub.waitForSelector('.modal.open .bn-lb', { state: 'detached' }).catch(() => {});
  await pub.waitForTimeout(300);
  check(await pub.evaluate(() => document.activeElement?.classList.contains('bn-thumb') ?? false), 'focus goes back to the thumbnail on close');

  const view = pub.locator('.bn-pdf a[target=_blank]');
  const viewHref = await view.getAttribute('href');
  check(viewHref?.endsWith('?inline=1'), 'View ↗ opens ?inline=1 in a new tab', viewHref);
  const inline = await pub.request.get(`${BASE_URL}${viewHref}`);
  const h = inline.headers();
  check(inline.status() === 200 && /^inline/.test(h['content-disposition'] ?? ''), 'through the SSR server: Content-Disposition inline', h['content-disposition']);
  check(!('content-security-policy' in h), 'through the SSR server: no Content-Security-Policy on the inline PDF', h['content-security-policy']);
  const dlHref = await pub.locator('.bn-pdf a[download]').getAttribute('href');
  const dl = await pub.request.get(`${BASE_URL}${dlHref}`);
  check(/^attachment/.test(dl.headers()['content-disposition'] ?? ''), 'Download: Content-Disposition attachment');
  check((await pub.locator('.bn-share a[href^="https://wa.me/?text="]').count()) === 1, 'WhatsApp share link');
  check((await pub.locator('.bn-share button').count()) >= 1, 'copy-link button');

  // ---- rename the slug while published → the old link redirects -----------
  await page.goto(`${BASE_URL}/admin/beneficiaries`);
  await openEditorFor(page, stamp);
  const newSlug = `${oldSlug}-renamed`;
  await page.fill('.modal.open #f_slug', newSlug);
  await saveEditor(page);
  const old = await pub.request.get(`${BASE_URL}/${locale}/beneficiaries/${oldSlug}`, { maxRedirects: 0, headers: { Accept: 'text/html' } });
  check([301, 302, 308].includes(old.status()) && old.headers()['location'] === `/${locale}/beneficiaries/${newSlug}`, 'the old slug redirects to the new one on the first visit', `${old.status()} → ${old.headers()['location']}`);
  await pub.goto(`${BASE_URL}/${locale}/beneficiaries/${oldSlug}`);
  check(pub.url().endsWith(`/${locale}/beneficiaries/${newSlug}`), 'a browser following the old link lands on the renamed post');

  // ---- unpublish → 404 ------------------------------------------------------
  const unpub = await adminApi(page, 'PATCH', `/beneficiaries/${id}/publish`, { isPublished: false });
  check(unpub.status === 200, 'unpublished');
  const gone = await pub.request.get(`${BASE_URL}/${locale}/beneficiaries/${newSlug}`, { headers: { Accept: 'text/html' } });
  check(gone.status() === 404, 'the unpublished post answers 404', String(gone.status()));
  await pub.goto(`${BASE_URL}/${locale}/beneficiaries/${newSlug}`);
  await pub.screenshot({ path: path.join(out, '5-unpublished-404.png') });

  await adminApi(page, 'DELETE', `/beneficiaries/${id}`);
  await anon.close();
  await admin.close();
}

// Posts a previous, aborted run left behind (their English title always
// starts "E2E post"), so a re-run starts clean.
// One sign-in for the whole run, shared as a storageState: the API rate-limits
// logins, and eight fresh ones in a few minutes trip it.
let adminState;
async function cleanUpLeftovers(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page);
  adminState = await ctx.storageState();
  const { json } = await adminApi(page, 'GET', '/beneficiaries?limit=100&q=E2E%20post');
  const leftovers = (json?.data ?? []).filter((p) => p.titleEn?.startsWith('E2E post'));
  for (const p of leftovers) await adminApi(page, 'DELETE', `/beneficiaries/${p.id}`);
  if (leftovers.length) console.log(`(removed ${leftovers.length} post(s) left by an earlier run)`);
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await cleanUpLeftovers(browser);
  for (const locale of LOCALES) for (const theme of THEMES) for (const width of WIDTHS) {
    try {
      await runCombo(browser, locale, theme, width);
    } catch (err) {
      failures++;
      console.log(`    ✗ [${locale}-${theme}-${width}] aborted: ${String(err?.message ?? err).split('\n')[0]}`);
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll end-to-end checks passed.');
process.exitCode = failures ? 1 : 0;
