#!/usr/bin/env node
/**
 * A tripwire, not a schema validator: fetches a handful of live endpoints
 * and asserts every key declared on the matching hand-written interface in
 * src/app/core/api-types.public.ts is actually present on the response.
 * africa_api's openapi.json has no public response schemas (plan
 * correction 2/15), so these interfaces can silently drift from what the
 * backend actually returns — this is what catches that. It already earned
 * its keep once during the original build, when `sourceUrl` turned out to
 * be missing from an earlier draft of LIBRARY_ITEM_KEYS. `BodyMember` has
 * had the opposite history: this script's own `termFromYear`-doesn't-exist
 * finding was correct when it was made, and the backend has since added
 * the field for real (plan C0) — it's asserted below now that it's true.
 *
 * Presence is one-directional by default: extra fields on the response are
 * fine (entities are serialized wholesale, not through an allowlisting
 * DTO) and only missing declared keys fail the run. But a run with zero
 * extra-key warnings is exactly what let governance, features, icon,
 * hasMinutes and termFromYear all drift onto the wire unnoticed for a
 * whole session (plan C0) — so undeclared keys are now reported too, as a
 * non-fatal ⚠ warning rather than a ✗ failure, so this script is a drift
 * *detector*, not only a drift *alarm*.
 */

// The public site, not the API host: since the VPS move (africa_api's
// deploy/vps/README.md) the API has no public host of its own, and
// `api.africadawah.org` was retired. The SSR server on africadawah.org proxies
// `/api/...` to the private API, the same path the browser uses, so this
// checks the contract exactly as visitors see it. Override with API_ORIGIN to
// check a local API (e.g. http://localhost:3900).
// `||`, not `??`: CI passes this through as an empty string when the
// repository variable is unset, and an empty origin is never meaningful.
import { readFile } from 'node:fs/promises';

const API_ORIGIN = process.env.API_ORIGIN || 'https://africadawah.org';
const BASE = `${API_ORIGIN}/api/v1`;

// Plan B0: extends this script to the admin surface. Never hardcode real
// credentials here — the deeper login-and-assert group below only runs
// when both env vars are set (e.g. locally against the seeded bootstrap
// account, never committed), and is skipped with a warning otherwise. The
// unauthenticated-401 checks always run — they need no credentials and
// are exactly the kind of "does the auth wall still exist" regression a
// refactor could silently break.
const ADMIN_TEST_EMAIL = process.env.ADMIN_TEST_EMAIL;
const ADMIN_TEST_PASSWORD = process.env.ADMIN_TEST_PASSWORD;

// "All checks passed" used to be able to mean "half of it didn't run" — the
// admin login group and the meeting-detail check below can each skip
// silently. CHECK_CONTRACT_STRICT folds a nonzero skip count into the exit
// code too, for a deploy script that only checks $?; default off so a
// local run without admin credentials still exits 0.
const STRICT = process.env.CHECK_CONTRACT_STRICT === '1';

import {
  SITE_SETTINGS_KEYS,
  SITE_LOCATION_KEYS,
  LICENCE_KEYS,
  STAT_KEYS,
  NEWS_ITEM_KEYS,
  PRODUCT_KEYS,
  PARTNER_KEYS,
  PARTNER_DETAIL_KEYS,
  PARTNER_REF_KEYS,
  PARTNERS_PAGE_KEYS,
  PARTNERS_META_KEYS,
  CHANNEL_KEYS,
  CHANNEL_ICON_FIELDS,
  LANGUAGE_KEYS,
  LIBRARY_ITEM_KEYS,
  GOVERNANCE_BODY_KEYS,
  BODY_MEMBER_KEYS,
  BODY_MEMBER_PROFILE_KEYS,
  MEMBER_SITEMAP_KEYS,
  BODY_MEMBER_DETAIL_KEYS,
  ABOUT_ITEM_KEYS,
  HOME_PAYLOAD_KEYS,
  BENEFICIARY_CARD_KEYS,
  BENEFICIARY_POST_KEYS,
  BENEFICIARY_ATTACHMENT_KEYS,
  MEDIA_ASSET_KEYS,
  BENEFICIARY_NEIGHBOUR_KEYS,
  NEWS_DETAIL_KEYS,
  NEWS_NEIGHBOUR_KEYS,
  HOME_GOVERNANCE_KEYS,
  HOME_GOVERNANCE_DOCUMENTS_KEYS,
  HOME_FEATURES_KEYS,
  GOV_DOC_CATEGORY_SLUGS,
  BODY_HUB_KEYS,
  BODY_HUB_BODY_KEYS,
  BODY_HUB_COUNTS_KEYS,
  GOV_DOC_CATEGORY_ITEM_KEYS,
  PAGINATED_KEYS,
  LIST_ENVELOPE_KEYS,
  MEETING_LIST_ITEM_KEYS,
  MEETING_DETAIL_KEYS,
  DOC_CATEGORY_KEYS,
  GOV_DOCUMENT_KEYS,
  ADMIN_LOGIN_RESPONSE_KEYS,
  ADMIN_USER_KEYS,
} from './contract-manifest.mjs';

// AFRICA-FIX H4: the key lists live in contract-manifest.mjs, shared with check-contract-spec.mjs.
let failures = 0;
let skipped = 0;

function assertKeys(obj, keys, label) {
  if (obj == null || typeof obj !== 'object') {
    console.error(`✗ ${label}: expected an object, got ${obj === null ? 'null' : typeof obj}`);
    failures++;
    return;
  }
  const missing = keys.filter((k) => !(k in obj));
  if (missing.length) {
    console.error(`✗ ${label}: missing ${missing.join(', ')}`);
    failures++;
  } else {
    console.log(`✓ ${label}`);
  }
}

// Presence alone passes on `null` — and a null where the UI does
// arithmetic or branches on a boolean is exactly the kind of drift a
// key-only check waves through. `features.donations === null` would
// silently disable-by-accident rather than gate a real flag;
// `governance.documents.total === null` would render a blank hero fact.
function assertType(obj, key, expectedType, label) {
  if (obj == null || typeof obj !== 'object' || !(key in obj)) return; // assertKeys already reported this
  const value = obj[key];
  const actualType = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (actualType !== expectedType) {
    console.error(`✗ ${label}.${key}: expected ${expectedType}, got ${actualType}`);
    failures++;
  }
}

function assertEquals(actual, expected, label) {
  if (actual !== expected) {
    console.error(`✗ ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    failures++;
  }
}

function warnExtraKeys(obj, keys, label) {
  if (obj == null || typeof obj !== 'object') return;
  const extra = Object.keys(obj).filter((k) => !keys.includes(k));
  if (extra.length) console.warn(`⚠ ${label}: undeclared on the interface — ${extra.join(', ')}`);
}

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.json();
}

// For endpoints where a particular non-2xx is itself the expected,
// contract-worthy behaviour (redirects/resolve on an unregistered path
// must 404, not 500 or 200) — any *other* status still throws.
async function getJsonAllowingStatus(path, allowedStatuses) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok && !allowedStatuses.includes(res.status)) {
    throw new Error(`${path} → HTTP ${res.status}`);
  }
  return { status: res.status, body: await res.json() };
}

// Each check group is independent and shouldn't hide every check after it
// just because one endpoint is down — main() used to be a single
// try-free sequence under one outer `.catch()`, so the first thrown
// `getJson` aborted the entire run silently past that point.
// Node's fetch reports every network failure as a bare "fetch failed" and
// keeps the real reason (ENOTFOUND, ECONNREFUSED, a certificate error) on
// `err.cause`. Without it, a retired hostname looked exactly like an outage.
function describeError(err) {
  const cause = err?.cause;
  const detail = cause?.code || cause?.message;
  return detail ? `${err.message} (${detail})` : err.message;
}

async function group(name, fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`✗ ${name}: errored — ${describeError(err)}`);
    failures++;
  }
}

async function main() {
  console.log(`Checking contract against ${BASE}\n`);

  let firstMeetingId = null;

  await group('HomePayload', async () => {
    const home = await getJson('/home');
    assertKeys(home, HOME_PAYLOAD_KEYS, 'HomePayload');
    assertKeys(home.settings, SITE_SETTINGS_KEYS, 'HomePayload.settings (SiteSettings)');
    if (home.stats?.[0]) assertKeys(home.stats[0], STAT_KEYS, 'HomePayload.stats[0] (Stat)');
    if (home.news?.[0]) assertKeys(home.news[0], NEWS_ITEM_KEYS, 'HomePayload.news[0] (NewsItem)');
    if (home.products?.[0]) assertKeys(home.products[0], PRODUCT_KEYS, 'HomePayload.products[0] (Product)');
    if (home.partners?.[0]) assertKeys(home.partners[0], PARTNER_KEYS, 'HomePayload.partners[0] (Partner)');
    assertKeys(home.partnersMeta, PARTNERS_META_KEYS, 'HomePayload.partnersMeta (doc 51 G)');
    if (home.channels?.[0]) assertKeys(home.channels[0], CHANNEL_KEYS, 'HomePayload.channels[0] (Channel)');
    if (home.languages?.[0]) assertKeys(home.languages[0], LANGUAGE_KEYS, 'HomePayload.languages[0] (Language)');
    if (home.library?.latest?.[0]) assertKeys(home.library.latest[0], LIBRARY_ITEM_KEYS, 'HomePayload.library.latest[0] (LibraryItem)');
    const firstAboutItem = Object.values(home.aboutItems ?? {}).flat()[0];
    if (firstAboutItem) assertKeys(firstAboutItem, ABOUT_ITEM_KEYS, 'HomePayload.aboutItems[*][0] (AboutItem)');

    assertKeys(home.beneficiaries, ['latest'], 'HomePayload.beneficiaries');
    assertType(home.beneficiaries, 'latest', 'array', 'HomePayload.beneficiaries');
    if (home.beneficiaries?.latest?.[0]) assertKeys(home.beneficiaries.latest[0], BENEFICIARY_CARD_KEYS, 'HomePayload.beneficiaries.latest[0] (BeneficiaryCard)');

    assertKeys(home.governance, HOME_GOVERNANCE_KEYS, 'HomePayload.governance');
    assertKeys(home.governance?.documents, HOME_GOVERNANCE_DOCUMENTS_KEYS, 'HomePayload.governance.documents');
    assertType(home.governance?.documents, 'total', 'number', 'HomePayload.governance.documents');
    assertType(home.governance?.documents, 'byCategory', 'object', 'HomePayload.governance.documents');
    for (const slug of GOV_DOC_CATEGORY_SLUGS) {
      const count = home.governance?.documents?.byCategory?.[slug];
      if (count !== undefined) assertType(home.governance.documents.byCategory, slug, 'number', `HomePayload.governance.documents.byCategory`);
    }
    assertKeys(home.governance?.members, ['assembly', 'board'], 'HomePayload.governance.members');
    assertKeys(home.governance?.meetings, ['assembly', 'board'], 'HomePayload.governance.meetings');

    assertKeys(home.features, HOME_FEATURES_KEYS, 'HomePayload.features');
    assertType(home.features, 'donations', 'boolean', 'HomePayload.features');

    warnExtraKeys(home, HOME_PAYLOAD_KEYS, 'HomePayload');
  });

  await group('GET /home settings.location / donateNote (doc 45 §E)', async () => {
    const home = await getJson('/home');
    const location = home.settings?.location;
    if (location === null) console.log('✓ settings.location is null (no map point set)');
    else {
      assertKeys(location, SITE_LOCATION_KEYS, 'settings.location');
      assertType(location, 'lat', 'number', 'settings.location');
      assertType(location, 'lng', 'number', 'settings.location');
      assertType(location, 'zoom', 'number', 'settings.location');
    }
    const note = home.settings?.donateNote;
    if (note !== null && typeof note !== 'string') {
      console.error(`✗ settings.donateNote: expected string or null, got ${typeof note}`);
      failures++;
    } else console.log(`✓ settings.donateNote is ${note === null ? 'null' : 'a string'}`);
  });

  // Doc 50 §5.1: the web's icon set (CHANNEL_ICON_KEYS in icon.data.ts,
  // read as text — this script can't import TypeScript) must be exactly the
  // API's CHANNEL_ICONS, as published in its OpenAPI document's `icon` enum.
  await group('channel icons: web CHANNEL_ICON_KEYS = API icon enum', async () => {
    const src = await readFile(new URL('../src/app/shared/ui/icon/icon.data.ts', import.meta.url), 'utf8');
    const block = src.match(/export const CHANNEL_ICON_KEYS = \[([\s\S]*?)\] as const;/);
    const web = block ? [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
    let doc = null;
    try {
      const res = await fetch(`${API_ORIGIN}/api/docs-json`, { signal: AbortSignal.timeout(10000) });
      if (res.ok) doc = await res.json();
    } catch {
      doc = null;
    }
    if (!doc && process.env.OPENAPI_PATH) doc = JSON.parse(await readFile(process.env.OPENAPI_PATH, 'utf8'));
    // The enum lists `null` too (the field is nullable) — not an icon.
    const rawEnum = doc?.components?.schemas?.admin_channelsCreateDto?.properties?.icon?.enum;
    const api = Array.isArray(rawEnum) ? rawEnum.filter((k) => typeof k === 'string') : null;
    if (!api) {
      console.warn('⚠ channel icons: no `icon` enum in the API document (an API before doc 49 C, or /api/docs-json not served — set OPENAPI_PATH)');
      skipped++;
      return;
    }
    const missing = api.filter((k) => !web.includes(k));
    const extra = web.filter((k) => !api.includes(k));
    if (missing.length || extra.length || web.length !== api.length) {
      console.error(`✗ channel icons differ — web lacks [${missing.join(', ')}], API lacks [${extra.join(', ')}]`);
      failures++;
    } else {
      console.log(`✓ channel icons: ${web.length} keys, same set as the API`);
    }
  });
  await group('HomePayload.channels icon/href (doc 49 C)', async () => {
    const home = await getJson('/home');
    const c = home.channels?.[0];
    if (!c) {
      console.warn('⚠ HomePayload.channels: skipped — no published channel');
      skipped++;
      return;
    }
    if (!('icon' in c)) {
      console.warn('⚠ HomePayload.channels: no icon/href — this API predates doc 49 C');
      skipped++;
      return;
    }
    assertKeys(c, [...CHANNEL_KEYS, ...CHANNEL_ICON_FIELDS], 'HomePayload.channels[0] (Channel, doc 49 §4)');
    assertType(c, 'icon', 'string', 'HomePayload.channels[0]');
  });

  await group('GET /licences', async () => {
    const res = await getJson('/licences');
    assertKeys(res, ['data'], 'GET /licences');
    if (!Array.isArray(res.data)) throw new Error('GET /licences: `data` is not an array');
    if (res.data[0]) {
      assertKeys(res.data[0], LICENCE_KEYS, 'GET /licences.data[0] (PublicLicence)');
      assertType(res.data[0], 'isPrimary', 'boolean', 'GET /licences.data[0]');
      if (res.data[0].asset) assertKeys(res.data[0].asset, MEDIA_ASSET_KEYS, '...asset (MediaAsset)');
    } else console.log('✓ GET /licences: no published licences (empty data)');
  });

  await group('GET /licences/primary', async () => {
    const { status, body } = await getJsonAllowingStatus('/licences/primary', [404]);
    if (status === 404) console.log('✓ GET /licences/primary → 404 (no published primary)');
    else assertKeys(body, LICENCE_KEYS, 'GET /licences/primary (PublicLicence)');
  });

  await group('GET /languages', async () => {
    const languages = await getJson('/languages');
    if (Array.isArray(languages) && languages[0]) {
      assertKeys(languages[0], LANGUAGE_KEYS, 'GET /languages[0] (Language)');
    } else {
      console.error('✗ GET /languages: expected a non-empty array');
      failures++;
    }
  });

  await group('GET /library/audios', async () => {
    const audios = await getJson('/library/audios?limit=1');
    assertKeys(audios, PAGINATED_KEYS, 'GET /library/audios (Paginated<LibraryItem>)');
    if (audios.data?.[0]) assertKeys(audios.data[0], LIBRARY_ITEM_KEYS, 'GET /library/audios.data[0] (LibraryItem)');
    const cover = audios.data?.find((i) => i.coverAsset)?.coverAsset;
    if (cover) {
      assertKeys(cover, MEDIA_ASSET_KEYS, '...coverAsset (MediaAsset)');
      assertType(cover, 'previewReady', 'boolean', '...coverAsset');
    }
  });

  await group('GET /governance/bodies/assembly/members', async () => {
    const members = await getJson('/governance/bodies/assembly/members');
    assertKeys(members, ['body', 'members', ...LIST_ENVELOPE_KEYS], 'GET /governance/bodies/assembly/members');
    if (members.body) assertKeys(members.body, GOVERNANCE_BODY_KEYS, '...body (GovernanceBody)');
    if (members.members?.[0]) assertKeys(members.members[0], BODY_MEMBER_KEYS, '...members[0] (BodyMember)');
  });
  await group('GET /governance/members/:id (BodyMemberDetail)', async () => {
    const list = await getJson('/governance/bodies/board/members');
    const first = list.members?.[0];
    if (!first) {
      console.warn('⚠ GET /governance/members/:id: skipped — no published board member');
      skipped++;
      return;
    }
    if (!('brief' in first)) {
      console.warn('⚠ GET /governance/members/:id: no profile fields — this API predates doc 49 B');
      skipped++;
      return;
    }
    assertKeys(first, BODY_MEMBER_PROFILE_KEYS, '...members[0] (BodyMember, doc 49 §3)');
    const detail = await getJson(`/governance/members/${encodeURIComponent(first.id)}`);
    assertKeys(detail, BODY_MEMBER_DETAIL_KEYS, 'GET /governance/members/:id (BodyMemberDetail)');
    // `hasProfile` (deprecated, doc 51 §2) is still sent for one release — not an unexpected key.
    warnExtraKeys(detail, [...BODY_MEMBER_DETAIL_KEYS, 'hasProfile'], 'GET /governance/members/:id (BodyMemberDetail)');
    assertKeys(detail.governanceBody, ['slug', 'name'], '...governanceBody');
    assertEquals(detail.governanceBody?.slug, 'board', '...governanceBody.slug');
    const missing = await getJsonAllowingStatus('/governance/members/999999999', [404]);
    assertEquals(missing.status, 404, 'GET /governance/members/:unknown status');
  });

  await group('GET /governance/member-ids (doc 51 F)', async () => {
    const res = await getJsonAllowingStatus('/governance/member-ids', [404]);
    if (res.status === 404) {
      console.warn('⚠ GET /governance/member-ids: 404 — this API predates doc 51 F');
      skipped++;
      return;
    }
    const ids = res.body;
    if (!Array.isArray(ids)) {
      console.error('✗ GET /governance/member-ids: expected an array');
      failures++;
      return;
    }
    if (ids[0]) {
      assertKeys(ids[0], MEMBER_SITEMAP_KEYS, '...[0] (member sitemap entry)');
      warnExtraKeys(ids[0], MEMBER_SITEMAP_KEYS, '...[0] (member sitemap entry)');
    } else {
      console.warn('⚠ GET /governance/member-ids: empty — no published member to check');
      skipped++;
    }
  });

  await group('GET /governance/bodies/board/meetings', async () => {
    const meetings = await getJson('/governance/bodies/board/meetings');
    assertKeys(meetings, ['body', 'meetings', ...LIST_ENVELOPE_KEYS], 'GET /governance/bodies/board/meetings');
    if (meetings.body) assertKeys(meetings.body, GOVERNANCE_BODY_KEYS, '...body (GovernanceBody)');
    if (meetings.meetings?.[0]) {
      const first = meetings.meetings[0];
      assertKeys(first, MEETING_LIST_ITEM_KEYS, '...meetings[0] (MeetingListItem)');
      assertEquals(first.minutesAsset, null, '...meetings[0].minutesAsset (list route never joins it)');
      assertType(first, 'hasMinutes', 'boolean', '...meetings[0]');
      firstMeetingId = first.id ?? null;
    }
  });

  // Only reachable once GET /governance/bodies/board/meetings above has
  // found an id — no bulk "any meeting" endpoint exists to seed this
  // otherwise.
  await group('GET /governance/meetings/:id', async () => {
    if (!firstMeetingId) {
      console.warn('⚠ GET /governance/meetings/:id: skipped — no meeting id available from the meetings-list check above');
      skipped++;
      return;
    }
    const detail = await getJson(`/governance/meetings/${firstMeetingId}`);
    assertKeys(detail, MEETING_DETAIL_KEYS, 'GET /governance/meetings/:id (MeetingDetailResponse)');
  });

  await group('GET /partners (PartnersPage, doc 51 G)', async () => {
    const page = await getJson('/partners?limit=48');
    assertKeys(page, PARTNERS_PAGE_KEYS, 'GET /partners');
    if (page.data?.[0]) {
      assertKeys(page.data[0], PARTNER_KEYS, '...data[0] (Partner)');
      warnExtraKeys(page.data[0], [...PARTNER_KEYS, 'sortOrder'], '...data[0] (Partner)');
      for (const hidden of ['showOnHome', 'showOnPage', 'homeSortOrder']) {
        if (hidden in page.data[0]) {
          console.error(`✗ GET /partners: ${hidden} must never reach the wire`);
          failures++;
        }
      }
    }
  });

  await group('GET /partners/slugs + /partners/:slug (doc 51 G)', async () => {
    const slugs = await getJson('/partners/slugs');
    if (!Array.isArray(slugs)) {
      console.error('✗ GET /partners/slugs: expected an array');
      failures++;
      return;
    }
    if (!slugs[0]) {
      console.warn('⚠ GET /partners/:slug: skipped — no published partner');
      skipped++;
      return;
    }
    assertKeys(slugs[0], ['slug', 'updatedAt'], '...slugs[0]');
    const detail = await getJson(`/partners/${encodeURIComponent(slugs[0].slug)}`);
    assertKeys(detail, PARTNER_DETAIL_KEYS, 'GET /partners/:slug (PartnerDetail)');
    warnExtraKeys(detail, [...PARTNER_DETAIL_KEYS, 'sortOrder'], 'GET /partners/:slug (PartnerDetail)');
    for (const side of ['prev', 'next']) {
      if (detail[side]) assertKeys(detail[side], PARTNER_REF_KEYS, `...${side} (PartnerRef)`);
    }
    const missing = await getJsonAllowingStatus('/partners/no-such-partner-zz', [404]);
    assertEquals(missing.status, 404, 'GET /partners/:unknown status');
  });

  await group('GET /governance/bodies/assembly (BodyHubResponse, doc 51 E)', async () => {
    const hub = await getJson('/governance/bodies/assembly');
    assertKeys(hub, BODY_HUB_KEYS, 'GET /governance/bodies/assembly');
    warnExtraKeys(hub, BODY_HUB_KEYS, 'GET /governance/bodies/assembly');
    assertKeys(hub.body, BODY_HUB_BODY_KEYS, '...body (GovernanceBodyDetail)');
    assertKeys(hub.counts, BODY_HUB_COUNTS_KEYS, '...counts');
    assertType(hub.counts, 'members', 'number', '...counts');
    assertType(hub.counts, 'meetings', 'number', '...counts');
    if (hub.members?.[0]) assertKeys(hub.members[0], BODY_MEMBER_KEYS, '...members[0] (BodyMember)');
    if (hub.meetings?.[0]) assertKeys(hub.meetings[0], MEETING_LIST_ITEM_KEYS, '...meetings[0] (MeetingListItem)');
    const missing = await getJsonAllowingStatus('/governance/bodies/no-such-body', [404]);
    assertEquals(missing.status, 404, 'GET /governance/bodies/:unknown status');
  });

  await group('GET /governance/categories (doc 51 E)', async () => {
    const cats = await getJson('/governance/categories');
    if (!Array.isArray(cats)) {
      console.error('✗ GET /governance/categories: expected an array');
      failures++;
      return;
    }
    if (cats[0]) {
      assertKeys(cats[0], GOV_DOC_CATEGORY_ITEM_KEYS, '...[0] (GovDocCategoryItem)');
      warnExtraKeys(cats[0], GOV_DOC_CATEGORY_ITEM_KEYS, '...[0] (GovDocCategoryItem)');
    }
    const slugs = cats.map((c) => c.slug);
    const missingSlugs = GOV_DOC_CATEGORY_SLUGS.filter((s) => !slugs.includes(s));
    if (missingSlugs.length) {
      console.error(`✗ GET /governance/categories: missing ${missingSlugs.join(', ')}`);
      failures++;
    } else {
      console.log('✓ GET /governance/categories lists every document page');
    }
  });

  for (const slug of GOV_DOC_CATEGORY_SLUGS) {
    await group(`GET /governance/documents/${slug}`, async () => {
      const documents = await getJson(`/governance/documents/${slug}`);
      // `category`, not `body` — the one shape that differs from the
      // other two list routes (plan correction 4).
      assertKeys(documents, ['category', 'documents', ...LIST_ENVELOPE_KEYS], `GET /governance/documents/${slug}`);
      if (documents.category) assertKeys(documents.category, DOC_CATEGORY_KEYS, '...category (DocCategory)');
      if (documents.documents?.[0]) assertKeys(documents.documents[0], GOV_DOCUMENT_KEYS, '...documents[0] (GovDocument)');
      const asset = documents.documents?.find((d) => d.asset)?.asset;
      if (asset) {
        assertKeys(asset, MEDIA_ASSET_KEYS, '...documents[].asset (MediaAsset)');
        assertType(asset, 'previewReady', 'boolean', '...documents[].asset');
      }
    });
  }

  // docs/42 §5.6: the list, one detail (skipped with a warning while the list
  // is empty, like the meeting detail above), and the slugs feed the
  // sitemap reads.
  let firstBeneficiarySlug = null;
  // Doc 50 §2: the news list and a post page (api-types.public.ts NewsItem /
  // NewsDetail). An API without doc 49 A's prev/next is a skip, not a
  // failure, so this stays green against an older backend.
  let firstNewsSlug = null;
  await group('GET /news', async () => {
    const list = await getJson('/news?page=1&limit=12');
    assertKeys(list, PAGINATED_KEYS, 'GET /news (Paginated<NewsItem>)');
    assertType(list, 'data', 'array', 'GET /news');
    if (list.data?.[0]) {
      assertKeys(list.data[0], NEWS_ITEM_KEYS, '...data[0] (NewsItem)');
      warnExtraKeys(list.data[0], NEWS_ITEM_KEYS, '...data[0] (NewsItem)');
      if (list.data[0].coverAsset) assertKeys(list.data[0].coverAsset, MEDIA_ASSET_KEYS, '...data[0].coverAsset (MediaAsset)');
      firstNewsSlug = list.data[0].slug ?? null;
    }
  });
  await group('GET /news/:slug (NewsDetail)', async () => {
    if (!firstNewsSlug) {
      console.warn('⚠ GET /news/:slug: skipped — no published post in the list above');
      skipped++;
      return;
    }
    const post = await getJson(`/news/${encodeURIComponent(firstNewsSlug)}`);
    if (!('prev' in post) || !('next' in post)) {
      console.warn('⚠ GET /news/:slug: no prev/next — this API predates doc 49 A');
      skipped++;
      assertKeys(post, NEWS_ITEM_KEYS, 'GET /news/:slug (NewsItem)');
      return;
    }
    assertKeys(post, NEWS_DETAIL_KEYS, 'GET /news/:slug (NewsDetail)');
    warnExtraKeys(post, NEWS_DETAIL_KEYS, 'GET /news/:slug (NewsDetail)');
    for (const side of ['prev', 'next']) {
      if (post[side]) assertKeys(post[side], NEWS_NEIGHBOUR_KEYS, `...${side} (NewsNeighbour)`);
    }
    const missing = await getJsonAllowingStatus('/news/__no-such-post__', [404]);
    assertEquals(missing.status, 404, 'GET /news/:unknown status');
  });

  await group('GET /beneficiaries', async () => {
    const list = await getJson('/beneficiaries?limit=12');
    assertKeys(list, PAGINATED_KEYS, 'GET /beneficiaries (Paginated<BeneficiaryCard>)');
    if (list.data?.[0]) {
      assertKeys(list.data[0], BENEFICIARY_CARD_KEYS, '...data[0] (BeneficiaryCard)');
      assertKeys(list.data[0].attachmentCounts, ['image', 'pdf'], '...data[0].attachmentCounts');
      warnExtraKeys(list.data[0], BENEFICIARY_CARD_KEYS, '...data[0] (BeneficiaryCard)');
      firstBeneficiarySlug = list.data[0].slug ?? null;
    }
  });
  await group('GET /beneficiaries/:slug (BeneficiaryPost)', async () => {
    if (!firstBeneficiarySlug) {
      console.warn('⚠ GET /beneficiaries/:slug: skipped — no published post in the list above');
      skipped++;
      return;
    }
    const post = await getJson(`/beneficiaries/${encodeURIComponent(firstBeneficiarySlug)}`);
    assertKeys(post, BENEFICIARY_POST_KEYS, 'GET /beneficiaries/:slug (BeneficiaryPost)');
    warnExtraKeys(post, BENEFICIARY_POST_KEYS, 'GET /beneficiaries/:slug (BeneficiaryPost)');
    assertType(post, 'attachments', 'array', 'GET /beneficiaries/:slug');
    if (post.attachments?.[0]) {
      assertKeys(post.attachments[0], BENEFICIARY_ATTACHMENT_KEYS, '...attachments[0] (BeneficiaryAttachment)');
      assertKeys(post.attachments[0].asset, MEDIA_ASSET_KEYS, '...attachments[0].asset (MediaAsset)');
    }
    for (const side of ['prev', 'next']) {
      if (post[side]) assertKeys(post[side], BENEFICIARY_NEIGHBOUR_KEYS, `...${side} (BeneficiaryNeighbour)`);
    }
  });
  await group('GET /beneficiaries/slugs', async () => {
    const slugs = await getJson('/beneficiaries/slugs');
    if (!Array.isArray(slugs)) {
      console.error('✗ GET /beneficiaries/slugs: expected an array');
      failures++;
      return;
    }
    if (slugs[0]) assertKeys(slugs[0], ['slug', 'updatedAt'], '...[0] (BeneficiarySlug)');
  });

  // The 15 legacy paths server.ts's LEGACY_REDIRECTS knows about (plan C6)
  // — sampled here, not asserted as present or absent either way: whether
  // each one is registered in the table yet is exactly the thing content
  // ops fills in over time (via the admin dashboard, once it exists), and
  // this script's job is to report that state, not gate on it. A count
  // going from 0 toward 15 across runs is the visible signal that C6's
  // boot-time warm (server.ts) has real, growing rows to pick up.
  const KNOWN_LEGACY_PATHS = [
    '/?p=7497', '/?p=7539', '/?p=7598', '/?p=7526', '/?p=7513',
    '/الخطط-التشغيلية',
    '/governance-category/اللوائح-والسياسات/', '/governance-category/حوكمة/',
    '/en/the-language/',
    '/?p=7829', '/?p=7834', '/?p=7812', '/?p=7818', '/?p=7824', '/?p=7839',
  ];

  await group('GET /redirects/resolve', async () => {
    const { status, body } = await getJsonAllowingStatus('/redirects/resolve?path=/__definitely-not-registered__', [404]);
    assertEquals(status, 404, 'GET /redirects/resolve?path=/__definitely-not-registered__ status');
    assertEquals(body?.code, 'NOT_FOUND', '...body.code');

    let registered = 0;
    for (const path of KNOWN_LEGACY_PATHS) {
      const result = await getJsonAllowingStatus(`/redirects/resolve?path=${encodeURIComponent(path)}`, [404]);
      if (result.status !== 404) registered++;
    }
    const message = `redirects table: ${registered}/${KNOWN_LEGACY_PATHS.length} of the known legacy paths are registered`;
    if (registered === 0) {
      console.warn(`⚠ ${message} — server.ts's in-code fallback is carrying all of them`);
    } else if (registered < KNOWN_LEGACY_PATHS.length) {
      console.log(`✓ ${message} — the rest still fall through to server.ts's in-code map`);
    } else {
      console.log(`✓ ${message} — server.ts's in-code map is now a pure fallback, never hit`);
    }
  });

  await group('admin: unauthenticated requests are rejected, not 500', async () => {
    // No cookie sent at all — this must 401 with a real problem+json body,
    // never a 500 (a route that isn't actually guarded) or a 200 (a guard
    // that silently no-ops when req.user is undefined).
    const res = await fetch(`${BASE}/admin/me`);
    assertEquals(res.status, 401, 'GET /admin/me (no cookie) status');
    const body = await res.json().catch(() => null);
    if (body) assertEquals(body.code, 'UNAUTHENTICATED', 'GET /admin/me (no cookie) body.code');
  });

  await group('admin: CSRF guard rejects a write with no token', async () => {
    // Deliberately hitting a route that would 401 first if unauthenticated
    // is the wrong test for "does the CSRF guard exist" — logout only
    // needs a cookie, not a body, so an anonymous POST here isolates
    // whichever guard runs first. Either 401 (no session) or 403
    // (CSRF guard) is an acceptable pass — both prove *some* guard is
    // still in front of this route; only a 200/404-as-if-unguarded fails.
    const res = await fetch(`${BASE}/admin/auth/logout`, { method: 'POST' });
    if (res.status !== 401 && res.status !== 403) {
      console.error(`✗ POST /admin/auth/logout (no cookie, no CSRF token): expected 401 or 403, got ${res.status}`);
      failures++;
    } else {
      console.log(`✓ POST /admin/auth/logout (no cookie, no CSRF token) → ${res.status}`);
    }
  });

  if (ADMIN_TEST_EMAIL && ADMIN_TEST_PASSWORD) {
    await group('admin: login + GET /admin/me + logout (real session)', async () => {
      const loginRes = await fetch(`${BASE}/admin/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_TEST_EMAIL, password: ADMIN_TEST_PASSWORD }),
      });
      if (!loginRes.ok) throw new Error(`POST /admin/auth/login → HTTP ${loginRes.status}`);
      // Node's fetch doesn't persist cookies across calls — carry the
      // Set-Cookie header forward by hand for the rest of this group.
      const setCookie = loginRes.headers.get('set-cookie');
      const cookie = setCookie ? setCookie.split(';')[0] : null;
      const login = await loginRes.json();
      assertKeys(login, ADMIN_LOGIN_RESPONSE_KEYS, 'POST /admin/auth/login');
      if (login.user) assertKeys(login.user, ADMIN_USER_KEYS, '...user (AdminUser)');
      assertType(login, 'csrfToken', 'string', 'POST /admin/auth/login');

      if (!cookie) throw new Error('POST /admin/auth/login: no Set-Cookie header on a successful login');

      const meRes = await fetch(`${BASE}/admin/me`, { headers: { cookie } });
      if (!meRes.ok) throw new Error(`GET /admin/me (with session) → HTTP ${meRes.status}`);
      const me = await meRes.json();
      assertKeys(me, [...ADMIN_USER_KEYS, 'csrfToken'], 'GET /admin/me (with session)');

      // Doc 50 §6 (API D, doc 49 §5): the forced-change flag on /me, and
      // `invitePending` on the users list (admins only).
      if ('mustChangePassword' in me) {
        assertType(me, 'mustChangePassword', 'boolean', 'GET /admin/me');
        const usersRes = await fetch(`${BASE}/admin/users`, { headers: { cookie } });
        if (usersRes.ok) {
          const users = await usersRes.json();
          if (Array.isArray(users) && users[0]) assertType(users[0], 'invitePending', 'boolean', 'GET /admin/users[0]');
        } else {
          console.warn(`⚠ GET /admin/users → HTTP ${usersRes.status} (not an admin account?) — invitePending not checked`);
        }
      } else {
        console.warn('⚠ GET /admin/me: no mustChangePassword — this API predates doc 49 D');
        skipped++;
      }

      const logoutRes = await fetch(`${BASE}/admin/auth/logout`, {
        method: 'POST',
        headers: { cookie, 'x-csrf-token': login.csrfToken },
      });
      assertEquals(logoutRes.status, 201, 'POST /admin/auth/logout (with session + CSRF token) status');
    });
  } else {
    console.warn('⚠ admin: login+me+logout — skipped, set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD to run it');
    skipped++;
  }

  const parts = [];
  if (failures) parts.push(`${failures} check(s) failed`);
  if (skipped) parts.push(`${skipped} group(s) skipped`);
  console.log(parts.length ? `\n${parts.join(', ')}.` : '\nAll checks passed, nothing skipped.');
  // process.exitCode, not process.exit() — the latter can force-close fetch's
  // still-draining keep-alive sockets and crash Node's libuv on Windows.
  process.exitCode = failures || (STRICT && skipped) ? 1 : 0;
}

main().catch((err) => {
  console.error('Contract check errored:', describeError(err));
  process.exitCode = 1;
});
