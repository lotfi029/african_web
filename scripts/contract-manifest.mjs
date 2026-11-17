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
// API 024 (library & partners redesign): type (the page's group) and year.
// The web reads both as optional, so it also runs against an older API.
export const PARTNER_KEYS = ['id', 'slug', 'type', 'year', 'name', 'brief', 'logoAsset', 'url', 'hasBody'];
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


// ---------------------------------------------------------------------------
// AFRICA-FIX H4: every method + path this app calls (after /api/v1, except
// /health), and the request fields each write sends. Path parameters are
// written as {name}; only their position matters. Built from a sweep of every
// ApiService / AdminApiService / HttpClient call site and src/server.ts.
// ---------------------------------------------------------------------------

/** Kernel collections: the inline editor's FieldDef names (+ what a screen's `transform` adds). */
export const KERNEL_WRITE_FIELDS = {
  'about-items': ['titleAr', 'titleEn', 'bodyAr', 'bodyEn', 'isPublished', 'kind'],
  bodies: ['nameAr', 'nameEn', 'descriptionAr', 'descriptionEn', 'introAr', 'introEn', 'coverAssetId', 'isPublished'],
  beneficiaries: [
    'titleAr', 'titleEn', 'excerptAr', 'excerptEn', 'bodyAr', 'bodyEn', 'personNameAr', 'personNameEn', 'personRoleAr', 'personRoleEn',
    'countryAr', 'countryEn', 'programmeAr', 'programmeEn', 'rating', 'languageCode', 'publishedOn', 'coverAssetId', 'isFeatured', 'isPublished', 'slug',
  ],
  channels: ['type', 'labelAr', 'labelEn', 'value', 'url', 'icon', 'isPublished'],
  documents: ['categoryId', 'titleAr', 'titleEn', 'year', 'version', 'effectiveOn', 'assetId', 'isPublished'],
  languages: ['code', 'nameAr', 'nameEn', 'nativeName', 'url', 'direction', 'isPublished'],
  library: [
    'type', 'titleAr', 'titleEn', 'nativeTitle', 'descriptionAr', 'descriptionEn', 'languageCode', 'presenterAr', 'presenterEn',
    'seriesAr', 'seriesEn', 'episodeNo', 'durationSeconds', 'publishedOn', 'coverAssetId', 'sourceUrl', 'isFeatured', 'isPublished',
  ],
  licences: ['titleAr', 'titleEn', 'number', 'issuerAr', 'issuerEn', 'issuedOn', 'expiresOn', 'assetId', 'isPublished'],
  meetings: [
    'bodyId', 'meetingNo', 'titleAr', 'titleEn', 'heldOn', 'venueAr', 'venueEn', 'attendeesCount', 'totalMembers',
    'summaryAr', 'summaryEn', 'resolutionsAr', 'resolutionsEn', 'minutesAssetId', 'isPublished',
  ],
  members: [
    'bodyId', 'nameAr', 'nameEn', 'roleAr', 'roleEn', 'termFromYear', 'photoAssetId', 'briefAr', 'briefEn', 'bodyAr', 'bodyEn', 'phone', 'email', 'orgPositionId', 'isPublished',
  ],
  // 018: the org chart's positions (admin/org-chart screen).
  'org-positions': ['nameAr', 'nameEn', 'parentId', 'tone', 'showHolders', 'isPublished'],
  news: ['titleAr', 'titleEn', 'publishedOn', 'coverAssetId', 'excerptAr', 'excerptEn', 'bodyAr', 'bodyEn', 'isFeatured', 'isPublished'],
  // API 024: the partners page group and the partnership's year.
  partners: ['nameAr', 'nameEn', 'slug', 'type', 'year', 'logoAssetId', 'url', 'briefAr', 'briefEn', 'bodyAr', 'bodyEn', 'isPublished', 'showOnHome', 'showOnPage'],
  // API 020: «مجالات عملنا» — the price is no longer edited, the card's link is.
  products: ['titleAr', 'titleEn', 'linkUrl', 'imageAssetId', 'summaryAr', 'summaryEn', 'isFeatured', 'isPublished'],
  // API 021: the library's books and files (admin/library-documents).
  'library-documents': ['type', 'titleAr', 'titleEn', 'authorAr', 'authorEn', 'languageCode', 'coverAssetId', 'fileAssetId', 'externalUrl', 'descriptionAr', 'descriptionEn', 'isPublished'],
  stats: ['value', 'labelAr', 'labelEn', 'subAr', 'subEn', 'isPublished'],
};
/** Fields only an edit sends (the form shows them for an existing row only). */
const UPDATE_ONLY = { partners: ['slug'], beneficiaries: ['slug'] };
/** Collections the screens create rows in (bodies are edit-only). */
const CREATABLE = Object.keys(KERNEL_WRITE_FIELDS).filter((c) => c !== 'bodies');
const PUBLISHABLE = ['about-items', 'beneficiaries', 'channels', 'documents', 'languages', 'library', 'library-documents', 'licences', 'meetings', 'members', 'news', 'org-positions', 'partners', 'products', 'stats'];
const SORTABLE = ['about-items', 'channels', 'documents', 'languages', 'library', 'library-documents', 'licences', 'members', 'org-positions', 'partners', 'products', 'stats'];
const DELETABLE = PUBLISHABLE;

const kernel = [];
for (const c of Object.keys(KERNEL_WRITE_FIELDS)) kernel.push({ method: 'GET', path: `/admin/${c}` });
for (const c of CREATABLE) kernel.push({ method: 'POST', path: `/admin/${c}`, body: KERNEL_WRITE_FIELDS[c].filter((f) => !(UPDATE_ONLY[c] ?? []).includes(f)) });
for (const c of Object.keys(KERNEL_WRITE_FIELDS)) kernel.push({ method: 'PATCH', path: `/admin/${c}/{id}`, body: KERNEL_WRITE_FIELDS[c] });
for (const c of PUBLISHABLE) kernel.push({ method: 'PATCH', path: `/admin/${c}/{id}/publish`, body: ['isPublished'] });
for (const c of SORTABLE) kernel.push({ method: 'POST', path: `/admin/${c}/reorder` });
for (const c of DELETABLE) kernel.push({ method: 'DELETE', path: `/admin/${c}/{id}` });

export const ROUTES = [
  // public
  { method: 'GET', path: '/home', response: HOME_PAYLOAD_KEYS },
  { method: 'GET', path: '/languages' },
  { method: 'GET', path: '/library/{type}' },
  { method: 'GET', path: '/library-documents/{type}' },
  // Library redesign: item pages (link items, and books/files).
  { method: 'GET', path: '/library/items/{slug}' },
  { method: 'GET', path: '/library-documents/items/{slug}' },
  { method: 'GET', path: '/news' },
  { method: 'GET', path: '/news/{slug}', response: NEWS_DETAIL_KEYS },
  { method: 'GET', path: '/beneficiaries' },
  { method: 'GET', path: '/beneficiaries/{slug}' },
  { method: 'GET', path: '/partners', response: PARTNERS_PAGE_KEYS },
  { method: 'GET', path: '/partners/{slug}', response: PARTNER_DETAIL_KEYS },
  { method: 'GET', path: '/governance/bodies/{slug}', response: BODY_HUB_KEYS },
  { method: 'GET', path: '/governance/bodies/{slug}/members' },
  { method: 'GET', path: '/governance/bodies/{slug}/meetings' },
  { method: 'GET', path: '/governance/meetings/{id}' },
  { method: 'GET', path: '/governance/documents/{slug}' },
  { method: 'GET', path: '/governance/members/{id}', response: BODY_MEMBER_DETAIL_KEYS },
  { method: 'GET', path: '/licences' },
  { method: 'GET', path: '/org-chart' },
  { method: 'POST', path: '/contact', body: ['fullName', 'email', 'phone', 'messageType', 'message', 'website', 'formRenderedAt'] },
  // src/server.ts (SSR)
  { method: 'GET', path: '/redirects/resolve' },
  { method: 'GET', path: '/beneficiaries/slugs' },
  { method: 'GET', path: '/partners/slugs' },
  { method: 'GET', path: '/governance/member-ids' },
  { method: 'GET', path: '/health' },
  // admin: auth and account
  { method: 'POST', path: '/admin/auth/login', body: ['email', 'password'] },
  { method: 'POST', path: '/admin/auth/logout' },
  { method: 'GET', path: '/admin/me' },
  { method: 'POST', path: '/admin/auth/forgot', body: ['email'] },
  { method: 'POST', path: '/admin/auth/reset/{token}', body: ['password'] },
  { method: 'POST', path: '/admin/auth/accept/{token}', body: ['password'] },
  { method: 'PATCH', path: '/admin/auth/password', body: ['currentPassword', 'newPassword'] },
  { method: 'GET', path: '/admin/auth/sessions' },
  { method: 'DELETE', path: '/admin/auth/sessions/{id}' },
  { method: 'DELETE', path: '/admin/auth/sessions' },
  // admin: overview, submissions, audit, users
  { method: 'GET', path: '/admin/overview' },
  { method: 'GET', path: '/admin/submissions' },
  { method: 'PATCH', path: '/admin/submissions/{id}/handle' },
  { method: 'DELETE', path: '/admin/submissions/{id}' },
  { method: 'GET', path: '/admin/audit' },
  { method: 'GET', path: '/admin/users' },
  { method: 'POST', path: '/admin/users' },
  { method: 'PATCH', path: '/admin/users/{id}', body: ['name', 'email', 'role', 'isLocked'] },
  { method: 'POST', path: '/admin/users/{id}/password', body: ['password', 'mustChangePassword', 'revokeSessions'] },
  { method: 'POST', path: '/admin/users/{id}/resend-invite' },
  { method: 'DELETE', path: '/admin/users/{id}' },
  // admin: settings, mail, cache, preview
  { method: 'GET', path: '/admin/settings' },
  {
    method: 'PUT',
    path: '/admin/settings',
    body: [
      'heroTitleAr', 'heroTitleEn', 'taglineAr', 'taglineEn', 'ctaLabelAr', 'ctaLabelEn', 'ctaUrlAr', 'ctaUrlEn', 'videoTitleAr', 'videoTitleEn', 'introSourceUrl',
      'gateTitleAr', 'gateTitleEn', 'gateLedeAr', 'gateLedeEn', 'licenceNo', 'authorityAr', 'authorityEn', 'foundedYear', 'location', 'donateNoteAr', 'donateNoteEn',
      'partnersHomeLimit', 'partnersHomeStyle', 'partnersPageIntroAr', 'partnersPageIntroEn',
    ],
  },
  { method: 'GET', path: '/admin/mail/settings' },
  {
    method: 'PUT',
    path: '/admin/mail/settings',
    body: ['isEnabled', 'driver', 'host', 'port', 'encryption', 'username', 'fromNameAr', 'fromNameEn', 'fromEmail', 'replyTo', 'notifyEmail', 'password'],
  },
  { method: 'POST', path: '/admin/mail/test', body: ['to'] },
  { method: 'GET', path: '/admin/mail/templates' },
  { method: 'PUT', path: '/admin/mail/templates/{key}', body: ['nameAr', 'nameEn', 'subjectAr', 'subjectEn', 'bodyAr', 'bodyEn', 'isEnabled'] },
  { method: 'POST', path: '/admin/mail/templates/{key}/preview', body: ['vars', 'locale'] },
  { method: 'GET', path: '/admin/mail/log' },
  { method: 'POST', path: '/admin/mail/log/{id}/retry' },
  { method: 'GET', path: '/admin/cache/stats' },
  { method: 'DELETE', path: '/admin/cache' },
  { method: 'GET', path: '/admin/preview-token' },
  // admin: media
  { method: 'GET', path: '/admin/media' },
  { method: 'POST', path: '/admin/media' },
  { method: 'PUT', path: '/admin/media/{id}/preview' },
  { method: 'GET', path: '/admin/media/integrity' },
  { method: 'PATCH', path: '/admin/media/{id}', body: ['altAr', 'altEn'] },
  { method: 'DELETE', path: '/admin/media/{id}' },
  // Library & partners redesign: partner logo checks and fixes.
  { method: 'GET', path: '/admin/media/{id}/logo-check' },
  { method: 'POST', path: '/admin/media/{id}/logo-fix' },
  // admin: bespoke writes
  { method: 'POST', path: '/admin/library/{id}/refresh-cover' },
  { method: 'GET', path: '/admin/library/{id}' },
  // Library redesign: the wizard checks a pasted link before saving.
  { method: 'POST', path: '/admin/library/resolve', body: ['url'] },
  { method: 'POST', path: '/admin/partners/home-order', body: ['ids'] },
  { method: 'PATCH', path: '/admin/licences/{id}/primary' },
  { method: 'GET', path: '/admin/doc-categories' },
  { method: 'GET', path: '/admin/beneficiaries/{id}/attachments' },
  { method: 'POST', path: '/admin/beneficiaries/{id}/attachments', body: ['assetId'] },
  { method: 'PATCH', path: '/admin/beneficiaries/{id}/attachments/{attachmentId}', body: ['captionAr', 'captionEn'] },
  { method: 'POST', path: '/admin/beneficiaries/{id}/attachments/reorder' },
  { method: 'DELETE', path: '/admin/beneficiaries/{id}/attachments/{attachmentId}' },
  // admin: the CRUD kernel
  ...kernel,
];
