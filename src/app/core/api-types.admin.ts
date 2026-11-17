/**
 * Hand-written admin response types (plan B0). `africa_api/openapi.json` carries
 * 0 response schemas across all 157 operations — Task 6.2 is deferred (doc 32
 * §0) — so codegen from the spec gives request DTOs only. These row shapes are
 * inferred from the backend's actual entities/services (read-only), not
 * guessed: each one is checked against the real TypeORM entity and, where a
 * service method visibly reshapes the row (sessions, mail settings), against
 * that reshaping specifically — never the raw entity where the two differ.
 *
 * `titleAr`/`titleEn` throughout, never collapsed `title` — the admin API
 * never runs public responses through the backend's own bilingual-collapse
 * interceptor (confirmed: `isAdminRoute` short-circuits it). Keep this file
 * and `api-types.public.ts` separate; one shared interface would compile and
 * be wrong at runtime (doc 32 hard rule).
 *
 * Regenerate/reconcile against a real Task 6.2 pass if/when the backend ever
 * adds response schemas — until then, treat this file as the source of truth
 * for what the dashboard expects back, and update it here first if a real
 * response disagrees.
 */

// Re-exported so admin code never has to reach into api-types.public.ts for
// a shape that happens to be identical — but it genuinely is identical
// (`{type,title,status,code,requestId}` + index signature), verified.
export type { ProblemDetails } from './api-types.public';
import type { PartnersHomeStyle } from './api-types.public';

/** Every admin list route, confirmed at `crud.factory.ts:35-40` and the
 * bespoke `admin/media`, `admin/submissions` list routes, which use the same
 * shape by convention (not by a shared base class). NOT in openapi.json. */
export interface PagedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

// ===========================================================================
// Auth / accounts
// ===========================================================================

export type UserRole = 'admin' | 'editor';

/** `toPublicUser()`, africa_api/src/users/public-user.ts — never includes
 * passwordHash. This is the exact, real response shape, not inferred. */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isLocked: boolean;
  failedLogins: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Doc 49 §5: set when the account must change its password before anything else. */
  mustChangePassword?: boolean;
  /** Doc 49 §5.3: invited but not yet accepted (the users list only). */
  invitePending?: boolean;
}

/** `POST admin/auth/login` / `GET admin/me` response. csrfToken is an HMAC of
 * the session hash, recomputed fresh each call — never persist it; re-fetch
 * from `GET admin/me` on reload instead (plan B1). */
export interface LoginResponse {
  user: AdminUser;
  csrfToken: string;
}

export interface MeResponse extends AdminUser {
  csrfToken: string;
}

/** `auth.service.ts:149-162`'s `listSessions()` — a deliberately reshaped,
 * minimal view, NOT the raw `session` entity (which also carries
 * `tokenHash`/`ipHash`, never sent to the client). Self-scoped to the caller
 * — `GET admin/auth/sessions` cannot list another user's sessions (plan
 * Decision 3, confirmed at `auth.controller.ts:64-66`). */
export interface SessionSummary {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

// ===========================================================================
// The 14 kernel collections — one row interface each. Fields are the
// corresponding Update*Dto's fields (a superset of Create*Dto, including
// `slug` where the backend auto-generates one) plus `id`/`createdAt`/
// `updatedAt`, which every kernel entity carries per `crud.factory.ts`'s
// base-entity convention.
// ===========================================================================

export interface AdminAboutItem {
  id: string;
  kind: 'goal' | 'mission' | 'value' | 'feature' | 'vision';
  icon: string | null;
  titleAr: string;
  titleEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminGovernanceBody {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  /** Doc 51 §1.2: the hub page's intro (Markdown) and cover. */
  introAr: string | null;
  introEn: string | null;
  coverAssetId: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminChannel {
  id: string;
  type: string;
  labelAr: string;
  labelEn: string | null;
  value: string | null;
  url: string | null;
  /** Doc 49 §4: one of CHANNEL_ICONS, or null for the type's default. */
  icon: string | null;
  /** Deprecated (doc 49 §4.2), no longer edited. */
  iconAssetId: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDocCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  layout: 'by_year' | 'by_order';
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDocument {
  id: string;
  categoryId: string;
  titleAr: string;
  titleEn: string | null;
  year: string | null;
  version: string | null;
  effectiveOn: string | null;
  assetId: string | null;
  downloadCount: number;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLanguage {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string | null;
  nativeName: string;
  direction: 'ltr' | 'rtl';
  url: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Backs all 4 Library screens via `?type=` (plan B4). `slug` is
 * auto-generated (present on Update, absent on Create). */
export interface AdminLibraryItem {
  id: string;
  slug: string;
  type: 'audio' | 'video' | 'podcast' | 'image';
  titleAr: string;
  titleEn: string | null;
  nativeTitle: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  languageCode: string;
  presenterAr: string | null;
  presenterEn: string | null;
  seriesAr: string | null;
  seriesEn: string | null;
  episodeNo: number | null;
  durationSeconds: number | null;
  publishedOn: string | null;
  sourceUrl: string | null;
  // Server-resolved, never client-set directly — populated by
  // `POST admin/library/resolve` and echoed back on the row.
  sourceType: string | null;
  embedUrl: string | null;
  coverAssetId: string | null;
  /** Cleared by the nightly link check when the provider link stops working. */
  isAvailable?: boolean;
  /** API 023: the home page's main card for its section. */
  isFeatured?: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBodyMember {
  id: string;
  bodyId: string;
  nameAr: string;
  nameEn: string | null;
  roleAr: string;
  roleEn: string | null;
  photoAssetId: string | null;
  // Doc 49 §3: the member profile.
  briefAr: string | null;
  briefEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  phone: string | null;
  email: string | null;
  termFromYear: string | null;
  /** 018: the org-chart position this member holds (`admin/org-positions` id), or null. */
  orgPositionId: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** 018: `admin/org-positions` — one box of the organisational structure. */
export type AdminOrgTone = 'auto' | 'neutral' | 'sky' | 'green' | 'brand';
export interface AdminOrgPosition {
  id: string;
  nameAr: string;
  nameEn: string | null;
  /** The position this one reports to, or null at the top. At most five levels. */
  parentId: string | null;
  tone: AdminOrgTone;
  showHolders: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Publishable, NOT sortable (newest-first, no drag handle — by design,
 * confirmed: no `admin_meetingsCreateDto`/`UpdateDto`, only Publish/Reorder
 * in the spec's admin_ prefix; the real DTOs are the unprefixed
 * `CreateMeetingDto`/`UpdateMeetingDto`). */
export interface AdminMeeting {
  id: string;
  bodyId: string;
  meetingNo: number;
  titleAr: string;
  titleEn: string | null;
  heldOn: string;
  venueAr: string | null;
  venueEn: string | null;
  attendeesCount: number;
  totalMembers: number;
  summaryAr: string | null;
  summaryEn: string | null;
  resolutionsAr: string | null;
  resolutionsEn: string | null;
  minutesAssetId: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMeetingAttachment {
  id: string;
  meetingId: string;
  assetId: string;
  captionAr: string | null;
  captionEn: string | null;
  sortOrder: number;
  createdAt: string;
}

/** = "news" screen. Publishable, NOT sortable. */
export interface AdminPost {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string | null;
  excerptAr: string | null;
  excerptEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  coverAssetId: string | null;
  publishedOn: string;
  /** API 023: the home page's main card for its section. */
  isFeatured?: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPartner {
  id: string;
  nameAr: string;
  nameEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  logoAssetId: string | null;
  url: string | null;
  /** API migration 024: the partners page group, and the year the partnership started. */
  type?: 'implementation' | 'supporter' | 'award';
  year?: number | null;
  /** Doc 51 §3: the detail page slug (generated on create), its description and placement. */
  slug: string;
  bodyAr: string | null;
  bodyEn: string | null;
  showOnHome: boolean;
  showOnPage: boolean;
  homeSortOrder: number;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProduct {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string | null;
  summaryAr: string | null;
  summaryEn: string | null;
  priceSar: string | null;
  linkUrl: string | null;
  imageAssetId: string | null;
  /** API 023: the home page's main card for its section. */
  isFeatured?: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLibraryDocument {
  id: string;
  type: 'book' | 'file';
  slug: string;
  titleAr: string;
  titleEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  authorAr: string | null;
  authorEn: string | null;
  languageCode: string | null;
  coverAssetId: string | null;
  fileAssetId: string | null;
  externalUrl: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStat {
  id: string;
  value: string;
  labelAr: string;
  labelEn: string | null;
  subAr: string | null;
  subEn: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Neither publishable nor sortable — search only (kernel's own flags). */
export interface AdminRedirect {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  hits: number;
  createdAt: string;
}

// ===========================================================================
// Bespoke, non-kernel entities
// ===========================================================================

/** `GET/PUT admin/settings` — the hero + gate + licence singleton (plan
 * Decision 1: whether hero/gate/settings become one screen or three thin
 * ones sharing this same shape is still open; the wire shape is fixed
 * either way). introSourceType/introEmbedUrl are server-resolved from
 * introSourceUrl, never client-set. */
export interface AdminSiteSettings {
  id: string;
  licenceNo: string | null;
  authorityAr: string | null;
  authorityEn: string | null;
  foundedYear: string | null;
  heroTitleAr: string;
  heroTitleEn: string | null;
  taglineAr: string;
  taglineEn: string | null;
  ctaLabelAr: string | null;
  ctaLabelEn: string | null;
  /** https:// only — anything else is a 400 VALIDATION_FAILED. */
  ctaUrlAr: string | null;
  ctaUrlEn: string | null;
  videoTitleAr: string | null;
  videoTitleEn: string | null;
  introSourceUrl: string | null;
  introSourceType: string | null;
  introEmbedUrl: string | null;
  /** 016: the hero video's thumbnail (a media asset id), or null. */
  introCoverAssetId?: string | null;
  gateTitleAr: string | null;
  gateTitleEn: string | null;
  gateLedeAr: string | null;
  gateLedeEn: string | null;
  /** Doc 45 §E4: one object, or null for "no map". */
  location: AdminSiteLocation | null;
  /** Doc 45 §E5: Markdown. */
  donateNoteAr: string | null;
  donateNoteEn: string | null;
  updatedAt: string;
  /** Doc 51 §3.1: the landing page's partners section (limit 1–24, style) and the partners page intro (Markdown). */
  partnersHomeLimit?: number;
  partnersHomeStyle?: PartnersHomeStyle;
  partnersPageIntroAr?: string | null;
  partnersPageIntroEn?: string | null;
}

export interface AdminSiteLocation {
  lat: number;
  lng: number;
  /** 3–19 */
  zoom: number;
  labelAr: string;
  labelEn: string | null;
  provider: 'osm' | 'google';
}

/** `admin/licences` (doc 45 §E2). */
export interface AdminLicence {
  id: string;
  titleAr: string;
  titleEn: string | null;
  number: string;
  issuerAr: string | null;
  issuerEn: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  assetId: string | null;
  isPrimary: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET admin/submissions` — verified against a real live response at B7
 * kickoff; the B0-era guess below (a wide union with every raw
 * contact_messages/donations column) did not match at all. The real
 * shape is a redacted summary projection, not the raw union: no
 * `message` body text, no `phone`, no per-donation provider/receipt
 * detail — there is also no single-item `GET admin/submissions/:id` to
 * fetch more, confirmed against openapi.json (list/handle/remove only).
 * `status` carries a different enum per `kind` ('new'/'handled'/'spam'
 * for messages, 'pending'/'paid'/'failed'/'refunded' for donations) —
 * left as `string` rather than a fragile union of both. `notifyStatus`
 * null = no `mail_log` row at all (never attempted to send) — distinct
 * from a failed send. */
export interface AdminSubmission {
  id: string;
  kind: 'message' | 'donation';
  name: string | null;
  email: string | null;
  amountSar: string | null;
  status: string;
  notifyStatus: 'sent' | 'failed' | 'skipped' | 'queued' | null;
  /** Doc 45 §E3: a contact message's type; null for a donation. */
  messageType: 'enquiry' | 'complaint' | 'suggestion' | null;
  createdAt: string;
}

/** `media_assets` entity, `media.service.ts`. `storageKey` is an internal
 * filesystem path — verify at B5 kickoff whether the list endpoint actually
 * strips it before assuming a row is safe to log/display verbatim. */
/** `admin/beneficiaries` rows (docs/42 §5.6) — both languages, the entity
 * as stored. */
export interface AdminBeneficiaryPost {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string | null;
  excerptAr: string | null;
  excerptEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  personNameAr: string;
  personNameEn: string | null;
  personRoleAr: string | null;
  personRoleEn: string | null;
  countryAr: string | null;
  countryEn: string | null;
  programmeAr: string | null;
  programmeEn: string | null;
  rating: number | null;
  languageCode: string | null;
  coverAssetId: string | null;
  publishedOn: string;
  isPublished: boolean;
  isFeatured: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** `admin/beneficiaries/:postId/attachments` rows, the asset joined. */
export interface AdminBeneficiaryAttachment {
  id: string;
  postId: string;
  assetId: string;
  captionAr: string | null;
  captionEn: string | null;
  sortOrder: number;
  asset: AdminMediaAsset;
}

export interface AdminMediaAsset {
  id: string;
  publicId: string;
  kind: 'image' | 'pdf';
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  checksumSha256: string;
  widthPx: number | null;
  heightPx: number | null;
  altAr: string | null;
  altEn: string | null;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
  /** Doc 45 §B1: see MediaAsset.previewReady. */
  previewReady: boolean;
}

/** `GET admin/media/integrity` (admin only, doc 45 §B3): assets whose file
 * is gone from storage, and where each is used. */
export interface AdminMediaUsage {
  entity: string;
  id: string;
  label: string;
}
export interface AdminMediaIntegrity {
  missingOriginals: { id: string; publicId: string; kind: 'image' | 'pdf'; originalName: string; usedBy: AdminMediaUsage[] }[];
  missingVariants: { assetId: string; label: string }[];
  checkedAt: string;
}

/** `audit_log` entity. `diff` is the before/after payload the kernel's
 * `req.auditContext` mechanism records. */
export interface AdminAuditLogEntry {
  id: string;
  actorId: string | null;
  action: 'create' | 'update' | 'delete' | 'publish' | 'login' | string;
  entityType: string;
  entityId: string | null;
  entityLabel: string | null;
  diff: { before?: unknown; after?: unknown } | null;
  createdAt: string;
}

/** `GET admin/mail/settings` — NOT the raw entity. `mail-settings.service.ts`'s
 * own `get()` returns `{...settings, passwordIsSet}` with `passwordEncrypted`
 * always absent (`select:false` on the column, plus an explicit `delete`
 * after any write) — confirmed at the source, not inferred. The form must
 * never expect a password value back, only this boolean. */
export interface AdminMailSettings {
  id: string;
  isEnabled: boolean;
  driver: 'smtp' | 'log';
  host: string | null;
  port: number | null;
  encryption: 'none' | 'tls' | 'starttls';
  username: string | null;
  fromNameAr: string | null;
  fromNameEn: string | null;
  fromEmail: string | null;
  replyTo: string | null;
  notifyEmail: string | null;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestError: string | null;
  passwordIsSet: boolean;
}

export interface AdminMailTemplate {
  id: string;
  key: string;
  nameAr: string;
  nameEn: string | null;
  subjectAr: string;
  subjectEn: string | null;
  bodyAr: string;
  bodyEn: string | null;
  variables: string[];
  isEnabled: boolean;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMailLogEntry {
  id: string;
  templateKey: string;
  locale: 'ar' | 'en';
  toEmail: string;
  subject: string;
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  error: string | null;
  /** Verified live at B8: whether a retry payload was persisted for this
   * entry — true for a send that can actually be replayed via
   * `POST admin/mail/log/:id/retry`, not in the B0-era guess. */
  hasPayload: boolean;
  entityType: string | null;
  entityId: string | null;
  nextRetryAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

/** `GET admin/cache/stats` — verified live at B8 kickoff; the B0-era
 * guess (`totalEntries`/`totalBytes`/`byTag`) didn't match. The real
 * shape carries no per-tag breakdown at all — `CacheService.stats()`
 * only tracks aggregate counters. The 6 real, purgeable tag names come
 * from `cache-tag-registry.ts`'s own doc comment (the served/purged tag
 * set, not a table name): `home`, `news`, `governance`, `library`,
 * `languages`, `redirects` — enumerated as a constant below rather than
 * free-texted per screen. */
export interface AdminCacheStats {
  entries: number;
  maxEntries: number;
  hits: number;
  misses: number;
  hitRate: number;
  uptimeSeconds: number;
}

export const CACHE_TAGS = ['home', 'news', 'governance', 'library', 'languages', 'redirects'] as const;

/** `GET /admin/overview` — verified against a real live response at B6
 * kickoff (the hand-written placeholder this replaced guessed `counts`
 * as a `Record` and `recentChanges` as full `AdminAuditLogEntry[]`;
 * neither matched). `collections` omits `redirects` (neither publishable
 * nor sortable — no total/published pair makes sense for it) and
 * `recentActivity` is a genuinely lighter, redacted shape — no `id`
 * beyond a display id, no `actorId`, no `diff` — not the same type as
 * `GET admin/audit`'s full `AdminAuditLogEntry`. One request for the
 * whole landing screen: never also call `GET admin/audit` or fan out
 * `?limit=1` across the kernel collections for this. */
export interface AdminOverviewCollectionCount {
  collection: string;
  total: number;
  published: number;
}

export interface AdminOverviewActivity {
  id: string;
  action: string;
  entityType: string;
  entityLabel: string | null;
  createdAt: string;
}

export interface AdminOverview {
  collections: AdminOverviewCollectionCount[];
  /** Doc 51 §1.4: every document (drafts included) per category slug. Optional: absent before API PR E. */
  documentsByCategory?: Record<string, number>;
  recentActivity: AdminOverviewActivity[];
}

/** Library redesign: `POST admin/library/resolve` — a pasted link, resolved before saving. */
export interface AdminResolvedLink {
  sourceType: 'youtube' | 'soundcloud' | 'spotify' | 'upload' | 'link';
  providerRef: string | null;
  embedUrl: string | null;
  title: string | null;
  artworkUrl: string | null;
  durationSeconds: number | null;
  /** An existing item with the same provider link. */
  duplicateOf: { id: string; slug: string; titleAr: string } | null;
}

/** Library & partners redesign: `GET admin/media/:id/logo-check` (API logo-check.ts). */
export type LogoCheckKey = 'format' | 'size' | 'dimensions' | 'ratio' | 'background' | 'margin' | 'photo' | 'contrast';
export interface LogoCheck {
  key: LogoCheckKey;
  status: 'ok' | 'warn' | 'fail';
  values: Record<string, number | string | boolean>;
}
export interface LogoReport {
  checks: LogoCheck[];
  canSave: boolean;
  fixes: { trim: boolean; removeBackground: boolean };
}
