// scripts/contract-manifest.mjs — what this web app expects from africa_api.
//
// AFRICA-FIX H4. Two consumers:
//   - scripts/check-contract.mjs checks these response keys against a LIVE API;
//   - scripts/check-contract-spec.mjs checks ROUTES (every method + path the
//     app calls, and the fields each write sends) against a committed OpenAPI
//     snapshot of the API's main branch (contract/api-main.openapi.json), so
//     CI fails before a web change that needs an unmerged API change ships.
//     That is what happened on 7-9 Oct 2026: doc 52 went live against an API
//     without doc 51, and every partner save was 400 unrecognized_keys.
//
// When the app starts calling a new route or sending a new field, add it to
// ROUTES. A kernel screen's form fields are checked against ROUTES by
// src/app/features/admin/kernel/contract-manifest.spec.ts.

export const SITE_SETTINGS_KEYS = [
  'id', 'licenceNo', 'authority', 'foundedYear', 'heroTitle', 'tagline',
  'ctaLabel', 'ctaUrl', 'videoTitle', 'introSourceUrl', 'introSourceType', 'introEmbedUrl',
  'gateTitle', 'gateLede',
  // Doc 45 §E4/§E5: the contact page's map point and the donate page's note.
  'location', 'donateNote',
];
export const SITE_LOCATION_KEYS = ['lat', 'lng', 'zoom', 'label', 'provider'];
// Doc 45 §E2: PublicLicence after locale collapse.
export const LICENCE_KEYS = ['id', 'title', 'number', 'issuer', 'issuedOn', 'expiresOn', 'isPrimary', 'asset'];
export const STAT_KEYS = ['id', 'value', 'label', 'sub', 'sortOrder'];
export const NEWS_ITEM_KEYS = ['id', 'slug', 'title', 'excerpt', 'body', 'coverAsset', 'publishedOn'];
export const PRODUCT_KEYS = ['id', 'slug', 'title', 'summary', 'priceSar', 'imageAsset', 'sortOrder'];
// Doc 51 §3.4 (API PR G): slug + hasBody; sortOrder is deprecated (kept one
// release), so it is tolerated but no longer required.
export const PARTNER_KEYS = ['id', 'slug', 'name', 'brief', 'logoAsset', 'url', 'hasBody'];
export const PARTNER_DETAIL_KEYS = [...PARTNER_KEYS, 'body', 'prev', 'next'];
export const PARTNER_REF_KEYS = ['slug', 'name'];
export const PARTNERS_PAGE_KEYS = ['data', 'total', 'page', 'limit', 'intro'];
export const PARTNERS_META_KEYS = ['total', 'style'];
export const CHANNEL_KEYS = ['id', 'type', 'label', 'value', 'url', 'iconAssetId', 'sortOrder'];
// Doc 50 §5 (API C, doc 49 §4): what the footer now draws and links from.
export const CHANNEL_ICON_FIELDS = ['icon', 'href'];
// libraryCounts (docs/42 §5): drives where a language chip links.
export const LANGUAGE_KEYS = ['id', 'code', 'name', 'nativeName', 'direction', 'url', 'sortOrder', 'libraryCounts'];
export const LIBRARY_ITEM_KEYS = [
  'id', 'type', 'slug', 'title', 'nativeTitle', 'description', 'languageCode',
  'presenter', 'series', 'episodeNo', 'durationSeconds', 'publishedOn',
  'coverAsset', 'sourceType', 'sourceUrl', 'embedUrl', 'isAvailable',
];
export const GOVERNANCE_BODY_KEYS = ['id', 'slug', 'name', 'description'];
// termFromYear: see the header comment — verified live on /home (plan C0).
export const BODY_MEMBER_KEYS = ['id', 'bodyId', 'name', 'role', 'photoAsset', 'termFromYear'];
// Doc 50 §3 (API B, doc 49 §3): the card fields and the profile page.
// Doc 51 §2 (API PR F): `hasProfile` is deprecated (always true) and will be
// dropped, so it is no longer a required key — warnExtraKeys tolerates it.
export const BODY_MEMBER_PROFILE_KEYS = [...BODY_MEMBER_KEYS, 'brief', 'phone', 'email'];
// Doc 51 §2: GET /governance/member-ids, for sitemap.xml.
export const MEMBER_SITEMAP_KEYS = ['id', 'bodySlug', 'updatedAt'];
export const BODY_MEMBER_DETAIL_KEYS = [...BODY_MEMBER_PROFILE_KEYS, 'body', 'governanceBody'];
export const ABOUT_ITEM_KEYS = ['id', 'kind', 'title', 'body', 'sortOrder', 'icon'];
export const HOME_PAYLOAD_KEYS = ['settings', 'stats', 'aboutItems', 'news', 'products', 'partners', 'partnersMeta', 'channels', 'languages', 'library', 'governance', 'features', 'beneficiaries'];
// docs/42 §5.6 — api-types.public.ts's BeneficiaryCard/Post/Attachment.
export const BENEFICIARY_CARD_KEYS = [
  'id', 'slug', 'title', 'excerpt', 'personName', 'personRole', 'country', 'programme',
  'rating', 'languageCode', 'publishedOn', 'isFeatured', 'coverAsset', 'attachmentCounts',
];
export const BENEFICIARY_POST_KEYS = [...BENEFICIARY_CARD_KEYS, 'body', 'attachments', 'prev', 'next'];
export const BENEFICIARY_ATTACHMENT_KEYS = ['id', 'caption', 'asset'];
// Doc 45 §B1: `previewReady` (true for images; for a PDF, once a preview exists).
export const MEDIA_ASSET_KEYS = ['id', 'publicId', 'kind', 'mimeType', 'sizeBytes', 'widthPx', 'heightPx', 'alt', 'previewReady'];
export const BENEFICIARY_NEIGHBOUR_KEYS = ['slug', 'title'];
// Doc 50 §2 (API A, doc 49 §2): GET /news/:slug adds the neighbours.
export const NEWS_DETAIL_KEYS = [...NEWS_ITEM_KEYS, 'prev', 'next'];
export const NEWS_NEIGHBOUR_KEYS = ['slug', 'title'];
export const HOME_GOVERNANCE_KEYS = ['documents', 'members', 'meetings'];
export const HOME_GOVERNANCE_DOCUMENTS_KEYS = ['total', 'byCategory'];
export const HOME_FEATURES_KEYS = ['donations'];
// Doc 51 §1.1 (API PR E, migration 014): the eight document pages.
export const GOV_DOC_CATEGORY_SLUGS = ['plans', 'strategic-plans', 'financial-reports', 'reports', 'policies', 'regulations', 'committees', 'governance'];
// Doc 51 §1.3: GET /governance/bodies/:slug (the hub) and GET /governance/categories.
export const BODY_HUB_KEYS = ['body', 'counts', 'members', 'meetings'];
export const BODY_HUB_BODY_KEYS = [...GOVERNANCE_BODY_KEYS, 'intro', 'coverAsset'];
export const BODY_HUB_COUNTS_KEYS = ['members', 'meetings'];
export const GOV_DOC_CATEGORY_ITEM_KEYS = ['slug', 'name', 'layout', 'count'];
export const PAGINATED_KEYS = ['data', 'total', 'page', 'limit'];
// Additive siblings shared by all three governance list routes (plan
// C0/C7) — not a `{data,...}` rewrap like PAGINATED_KEYS above, so it's
// checked separately alongside each route's own `body`/`category` +
// array-of-items keys rather than folded into one shared shape.
export const LIST_ENVELOPE_KEYS = ['total', 'page', 'limit'];
// hasMinutes: see api-types.public.ts's MeetingListItem — the list route
// never joins minutesAsset, so it's always null there; asserted below as
// an invariant, not just a key.
export const MEETING_LIST_ITEM_KEYS = [
  'id', 'bodyId', 'meetingNo', 'title', 'heldOn', 'venue', 'attendeesCount',
  'totalMembers', 'summary', 'resolutions', 'minutesAsset', 'hasMinutes', 'meetingYear',
];
export const MEETING_DETAIL_KEYS = ['meeting', 'attachments'];
export const DOC_CATEGORY_KEYS = ['id', 'slug', 'name', 'layout'];
export const GOV_DOCUMENT_KEYS = ['id', 'categoryId', 'title', 'year', 'version', 'effectiveOn', 'asset', 'downloadCount', 'sortOrder'];

// Admin (plan B0). titleAr/titleEn, never collapsed title — the admin
// surface never runs through the backend's public bilingual-collapse
// interceptor (confirmed: isAdminRoute short-circuits it there).
export const ADMIN_LOGIN_RESPONSE_KEYS = ['user', 'csrfToken'];
export const ADMIN_USER_KEYS = ['id', 'name', 'email', 'role', 'isLocked', 'failedLogins', 'lastLoginAt', 'createdAt', 'updatedAt'];

