// Hand-written (not generated — see plan correction 2): africa_api's openapi.json
// has no response schemas on any public GET endpoint. These interfaces match
// exactly what the backend's LocaleInterceptor produces at runtime: every
// `*Ar`/`*En` field pair is collapsed into one bare field (English when
// non-empty, else Arabic fallback). Verified directly against
// locale.interceptor.ts, home.service.ts, library-public.controller.ts, and
// the governance/documents controllers.

export type Locale = 'ar' | 'en';
export type MediaAssetKind = 'image' | 'pdf';
export type MediaVariantLabel = 'thumb' | 'card' | 'full';
export type LibraryItemType = 'audio' | 'video' | 'podcast' | 'image'; // singular — DB enum
export type LibrarySlug = 'audios' | 'videos' | 'podcasts' | 'images'; // plural — URL segment
export type ProviderSourceType = 'youtube' | 'soundcloud' | 'spotify' | 'upload' | 'link';
export type LangDirection = 'ltr' | 'rtl';

export interface MediaAsset {
  id: string;
  publicId: string;
  kind: MediaAssetKind;
  mimeType: string;
  sizeBytes: number;
  widthPx: number | null;
  heightPx: number | null;
  alt: string | null;
  /** Doc 45 §B1: always true for an image; for a PDF, true once a
   * first-page preview is uploaded, and /files/:id/thumb|card|full then
   * serve that preview. */
  previewReady: boolean;
}

export interface Language {
  id: string;
  code: string;
  name: string;
  nativeName: string;
  direction: LangDirection;
  url: string | null;
  sortOrder: number;
  /** Published library content per type (doc 41 §2), on both `/home`'s
   * `languages` and `/languages`. Drives where a language chip links
   * (docs/42 §5, `targetFor()` in core/nav-data.ts). Books and files are
   * counted since the library redesign; optional for an older API. */
  libraryCounts: Record<LibraryItemType, number> & Partial<Record<LibraryDocumentType, number>>;
}

export interface SiteSettings {
  id: string;
  licenceNo: string | null;
  authority: string | null;
  foundedYear: string | null;
  heroTitle: string;
  tagline: string;
  ctaLabel: string | null;
  /** The hero CTA's link (doc 41 §1), collapsed per locale like every other
   * pair: https://african.byenah.com/ar on Arabic pages, /en on English
   * ones. null when unset — the hero then falls back to the library. */
  ctaUrl: string | null;
  videoTitle: string | null;
  introSourceUrl: string | null;
  introSourceType: ProviderSourceType | null;
  introEmbedUrl: string | null;
  /** 016: the hero video's thumbnail (copied from YouTube, or picked in the dashboard), or null.
   * Optional: an API from before 016 doesn't send it. */
  introCoverAsset?: MediaAsset | null;
  gateTitle: string | null;
  gateLede: string | null;
  /** Doc 45 §E4: the contact page's map point (collapsed label), or null. */
  location: SiteLocation | null;
  /** Doc 45 §E5: the donate page's "how to donate" text, already sanitised HTML. */
  donateNote: string | null;
}

export interface SiteLocation {
  lat: number;
  lng: number;
  zoom: number;
  label: string;
  provider: 'osm' | 'google';
}

/** `GET /licences` → `{ data }` and `GET /licences/primary` (doc 45 §E2). */
export interface PublicLicence {
  id: string;
  title: string;
  number: string;
  issuer: string | null;
  /** YYYY-MM-DD */
  issuedOn: string | null;
  /** YYYY-MM-DD */
  expiresOn: string | null;
  isPrimary: boolean;
  asset: MediaAsset | null;
}

export interface Stat {
  id: string;
  value: string;
  label: string;
  sub: string | null;
  sortOrder: number;
}

/** 'vision' (API migration 022): the /about/vision page. */
export type AboutItemKind = 'goal' | 'mission' | 'value' | 'feature' | 'vision';
export interface AboutItem {
  id: string;
  kind: AboutItemKind;
  title: string;
  body: string | null;
  sortOrder: number;
  // Verified live on /home (plan C0): a token from IconComponent's IconName
  // set (icon.component.ts), or null. Typed as `string`, not `IconName`
  // itself — the backend column is constrained by a check, not by this
  // frontend's own union, so an icon name added to one without the other
  // should degrade at the call site (features.component.ts) rather than
  // fail to compile here. Every seed row has this null today.
  icon: string | null;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  /** Kept on the wire; the «مجالات عملنا» cards no longer show it. */
  priceSar: string | null;
  /** API migration 020: where the work-field card leads — an http(s) URL or a site path ("/ar/…"). Absent from an older API. */
  linkUrl?: string | null;
  imageAsset: MediaAsset | null;
  sortOrder: number;
}

/** API migration 024: the partners page's groups, in display order. */
export type PartnerType = 'implementation' | 'supporter' | 'award';
export const PARTNER_TYPES: readonly PartnerType[] = ['implementation', 'supporter', 'award'];

/** Doc 51 §3.4: a partner card — on /home and GET /partners. */
export interface Partner {
  id: string;
  /** The detail page: /:lang/partners/:slug. */
  slug: string;
  /** API migration 024: absent from an older API (read as 'supporter'). */
  type?: PartnerType;
  /** API migration 024: the year the partnership started. */
  year?: number | null;
  name: string;
  brief: string | null;
  logoAsset: MediaAsset | null;
  /** The partner's own site (http/https). */
  url: string | null;
  /** Whether the detail page has a description to show. */
  hasBody: boolean;
  /**
   * Kept by API G for one release; lists arrive already ordered.
   * @deprecated
   */
  sortOrder?: number;
}

/** Doc 51 §3.4: a neighbour on the partners page. */
export interface PartnerRef {
  slug: string;
  name: string;
}

/** Doc 51 §3.4: GET /partners/:slug. */
export interface PartnerDetail extends Partner {
  /** Sanitised HTML rendered from Markdown; null when empty. */
  body: string | null;
  prev: PartnerRef | null;
  next: PartnerRef | null;
}

/** Doc 51 §3.4: GET /partners?page&limit — the page intro (site settings, sanitised HTML) plus one page of cards. */
export interface PartnersPage extends Paginated<Partner> {
  intro: string | null;
}

/** Doc 51 §3.5: how /home draws its partners section. */
/** W7 / API migration 019: 'spotlight' = one featured partner, rotating. */
export type PartnersHomeStyle = 'logos' | 'cards' | 'spotlight';

export type ChannelType = 'phone' | 'whatsapp' | 'email' | 'address' | 'hours' | 'social';
export interface Channel {
  id: string;
  type: ChannelType;
  label: string;
  value: string | null;
  url: string | null;
  // Unlike coverAsset/imageAsset/logoAsset/photoAsset elsewhere, this
  // relation isn't joined on /home — only the raw FK column comes back.
  // Caught by scripts/check-contract.mjs; nothing in the app reads this
  // field today, but the type was wrong.
  iconAssetId: string | null;
  sortOrder: number;
  /** Doc 49 §4: one of the API's CHANNEL_ICONS keys (the type's default when none was picked). Absent from an older API. */
  icon?: string;
  /** Doc 49 §4.3: the public link, built by the API (null = not a link). Absent from an older API. */
  href?: string | null;
}

export interface LibraryItem {
  id: string;
  type: LibraryItemType;
  slug: string;
  title: string;
  nativeTitle: string | null;
  description: string | null;
  languageCode: string;
  // Not joined on the list endpoint (GET /library/:type) — only on the
  // single-item detail endpoint (bySlug). Never read `.language` from a list
  // response; use a `code -> direction` lookup built from GET /languages
  // instead (plan correction 12).
  language?: Language;
  presenter: string | null;
  series: string | null;
  episodeNo: number | null;
  durationSeconds: number | null;
  publishedOn: string | null;
  coverAsset: MediaAsset | null;
  sourceType: ProviderSourceType;
  /**
   * Present on the wire (the entity is serialized wholesale, not through an
   * allowlisting DTO — a minor backend follow-up worth flagging), but never
   * build an iframe from it: use `embedUrl` only (D-12).
   */
  sourceUrl: string | null;
  embedUrl: string | null;
  isAvailable: boolean;
}

/**
 * Library redesign: one row of GET /library/all — a link item or a book/file,
 * told apart by `kind`.
 */
export type LibraryFeedRow = ({ kind: 'item' } & LibraryItem) | ({ kind: 'document' } & LibraryDocument);

/** Library redesign: the list sorts every library route accepts. */
export type LibrarySort = 'editor' | 'newest' | 'title';
/** Library redesign: duration buckets — < 15 min, 15–45 min, > 45 min. */
export type DurationBucket = 'short' | 'medium' | 'long';

/** API migration 021: the library's «الكتب» / «الملفات» (GET /library-documents/:type). */
export type LibraryDocumentType = 'book' | 'file';
export interface LibraryDocument {
  id: string;
  type: LibraryDocumentType;
  slug: string;
  title: string;
  description: string | null;
  author: string | null;
  languageCode: string | null;
  coverAsset: MediaAsset | null;
  /** An uploaded PDF, when there is one. */
  fileAsset: MediaAsset | null;
  externalUrl: string | null;
  /** What the card opens: `/files/:publicId` for an uploaded PDF, else the external link. */
  url: string | null;
  /** True when `url` is off-site (open in a new tab). */
  isExternal: boolean;
  sortOrder: number;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface GovernanceBody {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

/** Doc 51 §1.3: GET /governance/bodies/:slug — a body's hub page. */
export interface GovernanceBodyDetail extends GovernanceBody {
  /** Sanitised HTML rendered from Markdown; null when empty. */
  intro: string | null;
  coverAsset: MediaAsset | null;
}

export interface BodyHubResponse {
  body: GovernanceBodyDetail;
  /** Published members and meetings of this body. */
  counts: { members: number; meetings: number };
  /** The first 8 published members by sort order. */
  members: BodyMember[];
  /** The latest 3 published meetings. */
  meetings: MeetingListItem[];
}

/** Doc 51 §1.3: GET /governance/categories — every published docs page with its count. */
export interface GovDocCategoryItem {
  slug: string;
  name: string;
  layout: DocCategoryLayout;
  count: number;
}

export interface BodyMember {
  id: string;
  bodyId: string;
  name: string;
  role: string;
  photoAsset: MediaAsset | null;
  // Verified live on /home (plan C0) — added on the backend since
  // check-contract.mjs's original header comment said it "doesn't exist";
  // that comment is now stale (removed there in the same change as this).
  termFromYear: string | null;
  /** Doc 49 §3: the card's one-paragraph summary. */
  brief: string | null;
  /** Public because the admin entered them on the member's record. */
  phone: string | null;
  email: string | null;
  /**
   * Doc 51 §2: always true now — every member has a profile page. Optional
   * because the API drops it in a later release; nothing reads it any more.
   * @deprecated
   */
  hasProfile?: boolean;
}

/** `GET /governance/members/:id` (doc 49 §3.3) — the card plus the rendered body and its governance body. */
export interface BodyMemberDetail extends BodyMember {
  /** Sanitised HTML from the API's Markdown, or null. */
  body: string | null;
  governanceBody: { slug: 'assembly' | 'board'; name: string };
}

export interface Meeting {
  id: string;
  bodyId: string;
  meetingNo: number;
  title: string;
  heldOn: string;
  venue: string | null;
  attendeesCount: number;
  totalMembers: number;
  summary: string | null;
  // Sanitised HTML only on GET /governance/meetings/:id — raw/untouched on
  // the list endpoint (plan correction 7). Never bind list-response
  // `resolutions` as trusted HTML.
  resolutions: string | null;
  minutesAsset: MediaAsset | null;
  meetingYear: string;
}

export interface MeetingAttachment {
  id: string;
  meetingId: string;
  asset: MediaAsset;
  caption: string | null;
  sortOrder: number;
}

// GET /governance/bodies/:slug/meetings — the LIST route never joins
// minutesAsset (governance.controller.ts has no `relations` there), so
// it's always null on this shape; hasMinutes is the only truthful signal
// there (plan C4). A separate interface extending Meeting, not a widened
// Meeting itself, so the distinction is a compile error at the one call
// site (governance.component.ts) that used to read the always-null field
// instead. GET /governance/meetings/:id is the only route where
// minutesAsset is real — that one still returns a bare Meeting.
export interface MeetingListItem extends Meeting {
  hasMinutes: boolean;
}

export type DocCategoryLayout = 'by_year' | 'by_order';
export interface DocCategory {
  id: string;
  slug: string;
  name: string;
  layout: DocCategoryLayout;
}

export interface GovDocument {
  id: string;
  categoryId: string;
  title: string;
  year: string | null;
  version: string | null;
  effectiveOn: string | null;
  asset: MediaAsset | null;
  downloadCount: number;
  sortOrder: number;
}

// The three governance list routes' response envelopes (plan C0/C7),
// verified live. Additive since the plan this replaces (`{body, members}`
// etc. with no pagination): total/page/limit were added as *siblings*,
// not a `{data,total,page,limit}` rewrap, specifically so the existing
// `{body, members}`/`{body, meetings}` shape kept working — see the
// backend's own governance.controller.ts class doc comment. Note
// documents uses `category`, not `body` — the one asymmetry between the
// three that's easy to get wrong by pattern-matching the other two.
export interface MembersResponse {
  body: GovernanceBody;
  members: BodyMember[];
  total: number;
  page: number;
  limit: number;
}
export interface MeetingsResponse {
  body: GovernanceBody;
  meetings: MeetingListItem[];
  total: number;
  page: number;
  limit: number;
}
export interface DocumentsResponse {
  category: DocCategory;
  documents: GovDocument[];
  total: number;
  page: number;
  limit: number;
}
export interface MeetingDetailResponse {
  meeting: Meeting & { body?: GovernanceBody };
  attachments: MeetingAttachment[];
}

export interface NewsItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  coverAsset: MediaAsset | null;
  publishedOn: string;
}

/** Doc 49 §2: a neighbouring published post, by `published_on, id`. */
export interface NewsNeighbour {
  slug: string;
  title: string;
}

/**
 * `GET /news/:slug` (doc 49 §2). `body` is the API's rendered, sanitised
 * HTML here — on the list (`GET /news`, `Paginated<NewsItem>`) it is the
 * raw Markdown and is never rendered. `excerpt` falls back to the body's
 * first ~180 characters when the editor left it empty.
 */
export interface NewsDetail extends NewsItem {
  /** The next older post, or null at the end of the feed. */
  prev: NewsNeighbour | null;
  /** The next newer post, or null at the start. */
  next: NewsNeighbour | null;
}

// The four governance document category slugs (matches
// nav-data.ts's DOCUMENT_CATEGORY_SLUGS) — kept local to this file rather
// than imported from nav-data.ts, which is app-routing vocabulary, not a
// wire shape. `Partial`: the backend only includes categories that
// actually have rows, so a brand-new category with zero documents is
// absent from the map rather than present at 0 (verified live: all four
// happen to be present today, but nothing guarantees a fifth won't be
// added without a corresponding document yet).
/** Doc 51 §1.1: the eight document pages (migration 014). */
export type GovDocCategorySlug = 'plans' | 'strategic-plans' | 'financial-reports' | 'reports' | 'policies' | 'regulations' | 'committees' | 'governance';

export interface HomeGovernanceSummary {
  documents: { total: number; byCategory: Partial<Record<GovDocCategorySlug, number>> };
  members: { assembly: number; board: number };
  meetings: { assembly: number; board: number };
}

export interface HomeFeatures {
  donations: boolean;
}

export interface HomePayload {
  settings: SiteSettings;
  stats: Stat[];
  aboutItems: Record<AboutItemKind, AboutItem[]>;
  news: NewsItem[];
  products: Product[];
  partners: Partner[];
  /** Doc 51 §3.5: `total` = partners on the partners page (drives \"view all\"); `style` = logos or cards. Optional: absent before API PR G. */
  partnersMeta?: { total: number; style: PartnersHomeStyle };
  channels: Channel[];
  languages: Language[];
  library: {
    /** Book/file counts arrive from API migration 021 on; absent from an older API. */
    counts: Record<LibraryItemType, number> & Partial<Record<LibraryDocumentType, number>>;
    latest: LibraryItem[];
  };
  // Verified live (plan C0): governance.documents.total is an exact
  // COUNT(*), unlike hero.component.ts's old per-category forkJoin which
  // summed `documents.length` off a paginated (limit 50) response and
  // under-reported past 50 docs in a category.
  governance: HomeGovernanceSummary;
  features: HomeFeatures;
  /** docs/42 §5.4: the 3 newest featured posts, or the 3 newest when none is
   * featured; empty before the first post is published. */
  beneficiaries: { latest: BeneficiaryCard[] };
}

// ===========================================================================
// Beneficiaries (docs/42 §5.6) — collapsed per locale by the API's
// LocaleInterceptor, like every other public type here: `title`, not
// `titleAr`/`titleEn`. Ground truth: africa_api
// src/beneficiaries/public-beneficiary.ts.
// ===========================================================================

export interface BeneficiaryCard {
  id: string;
  slug: string;
  title: string;
  /** Plain text, never HTML — the API derives it from the body when empty. */
  excerpt: string | null;
  personName: string;
  personRole: string | null;
  country: string | null;
  programme: string | null;
  /** 1..5 */
  rating: number | null;
  languageCode: string | null;
  /** YYYY-MM-DD */
  publishedOn: string;
  isFeatured: boolean;
  /** The cover, else the first image attachment. */
  coverAsset: MediaAsset | null;
  attachmentCounts: { image: number; pdf: number };
}

export interface BeneficiaryAttachment {
  id: string;
  caption: string | null;
  /** kind: 'image' | 'pdf' */
  asset: MediaAsset;
}

export interface BeneficiaryNeighbour {
  slug: string;
  title: string;
}

export interface BeneficiaryPost extends BeneficiaryCard {
  /** Sanitised HTML rendered by the API; null for a post that is only attachments. */
  body: string | null;
  attachments: BeneficiaryAttachment[];
  /** The next-newer post (list order is newest first). */
  prev: BeneficiaryNeighbour | null;
  /** The next-older post. */
  next: BeneficiaryNeighbour | null;
}

/** `GET /beneficiaries/slugs` — the per-post sitemap source. */
export interface BeneficiarySlug {
  slug: string;
  updatedAt: string;
}

export type ContactMessageType = 'enquiry' | 'complaint' | 'suggestion';

export interface ContactRequest {
  fullName: string;
  email: string;
  phone?: string | null;
  /** Doc 45 §E3; the API defaults to 'enquiry'. */
  messageType?: ContactMessageType;
  message: string;
  /** Honeypot — CSS-hidden, never filled by a real visitor. */
  website?: string;
  formRenderedAt: number;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  requestId: string;
  [k: string]: unknown;
}

// GET /redirects/resolve?path= (plan C6) — 404 with ProblemDetails
// (code: 'NOT_FOUND') when no row matches; verified live.
export interface RedirectResolution {
  toPath: string;
  statusCode: number;
}

/** One holder of an org-chart position: a published general-assembly / board member (018). */
export interface OrgHolder {
  id: string;
  name: string;
}

export type OrgTone = 'neutral' | 'sky' | 'green' | 'brand';

/** `GET /org-chart` → `{ data: OrgNode[] }`: one box of the organisational structure (018). */
export interface OrgNode {
  id: string;
  name: string;
  /** Already resolved by depth when the editor left it on `auto`. */
  tone: OrgTone;
  holders: OrgHolder[];
  children: OrgNode[];
}
