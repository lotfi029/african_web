import type { Language } from './api-types.public';

// Fixed route shapes — not fetched from the API. Four library types, eight
// governance pages in three families (matches 06-pages.js's PAGES.governance
// dispatch and PAGES.library dispatch).
export const LIBRARY_TYPES = ['audios', 'videos', 'podcasts', 'images'] as const;
export type LibrarySlug = (typeof LIBRARY_TYPES)[number];

// The public list route takes this plural slug (`/library/audios`), but
// HomePayload.library.counts (plan L5) is keyed by the DB's singular enum
// (LibraryItemType, api-types.public.ts) — a genuine naming mismatch
// between the two layers, not a typo either side can just drop.
export const LIBRARY_TYPE_BY_SLUG: Record<LibrarySlug, 'audio' | 'video' | 'podcast' | 'image'> = {
  audios: 'audio',
  videos: 'video',
  podcasts: 'podcast',
  images: 'image',
};

export type GovGroup = 'members' | 'meetings' | 'docs';
export type GovSlug =
  | 'assembly-members'
  | 'board-members'
  | 'assembly-meetings'
  | 'board-meetings'
  | 'plans'
  | 'reports'
  | 'policies'
  | 'governance'
  // Doc 46 F1: its own page (features/governance/licensing), routed before
  // `governance/:sub`, so it never reaches the governance page's data loading.
  | 'licensing';

export interface GovNavEntry {
  slug: GovSlug;
  group: GovGroup;
}

export const GOVERNANCE_PAGES: GovNavEntry[] = [
  { slug: 'assembly-members', group: 'members' },
  { slug: 'board-members', group: 'members' },
  { slug: 'assembly-meetings', group: 'meetings' },
  { slug: 'board-meetings', group: 'meetings' },
  { slug: 'plans', group: 'docs' },
  { slug: 'reports', group: 'docs' },
  { slug: 'policies', group: 'docs' },
  { slug: 'governance', group: 'docs' },
  { slug: 'licensing', group: 'docs' },
];

export const MEMBER_BODY_SLUGS: Record<string, 'assembly' | 'board'> = {
  'assembly-members': 'assembly',
  'board-members': 'board',
};
export const MEETING_BODY_SLUGS: Record<string, 'assembly' | 'board'> = {
  'assembly-meetings': 'assembly',
  'board-meetings': 'board',
};
export const DOCUMENT_CATEGORY_SLUGS = new Set(['plans', 'reports', 'policies', 'governance']);

/**
 * Where a language chip (home strip, gate page, a Beneficiaries post's
 * language chip) leads: the first library type, in the library's own order
 * (audio → video → podcast → image), that has published items in that
 * language — or `null` when it has none yet (docs/42 §5). Shared so the
 * strip and the gate can never disagree about the same language.
 *
 * Tolerates a missing `libraryCounts` (an API older than doc 41 §2) by
 * treating it as "no items", which keeps today's behaviour on both pages.
 */
export function targetFor(lang: Pick<Language, 'libraryCounts'>): LibrarySlug | null {
  const counts = lang.libraryCounts;
  if (!counts) return null;
  return LIBRARY_TYPES.find((slug) => (counts[LIBRARY_TYPE_BY_SLUG[slug]] ?? 0) > 0) ?? null;
}

/**
 * Doc 50 §7.1: the main navigation, in order. The desktop nav and the
 * phone panel both render this one array, so the two can't drift apart.
 * The two dropdowns are placeholders here; their menus stay in the header
 * (LIBRARY_TYPES and GOVERNANCE_PAGES above). Adding a top-level entry
 * (News, later) is one line here plus its `nav.*` label.
 */
export type MainNavKey = 'home' | 'about' | 'library' | 'governance' | 'beneficiaries' | 'contact';

export type MainNavEntry =
  | {
      key: MainNavKey;
      kind: 'link';
      /** Route segments after `/:lang`. */
      path: readonly string[];
      fragment?: string;
      /** routerLinkActive mode; `null` = no active state (fragment links). */
      active: 'exact' | 'prefix' | null;
    }
  | { key: 'library' | 'governance'; kind: 'dropdown' };

export const MAIN_NAV: readonly MainNavEntry[] = [
  { key: 'home', kind: 'link', path: [], active: 'exact' },
  { key: 'about', kind: 'link', path: [], fragment: 'about', active: null },
  { key: 'library', kind: 'dropdown' },
  { key: 'governance', kind: 'dropdown' },
  // The existing Beneficiaries page (posts and attachments), not the
  // language gateway — that keeps its own `nav.gate` CTA in the phone panel.
  { key: 'beneficiaries', kind: 'link', path: ['beneficiaries'], active: 'prefix' },
  // Doc 46 F2: a real page rather than the home page's #contact anchor.
  { key: 'contact', kind: 'link', path: ['contact'], active: 'prefix' },
];

/** Doc 50 §7.3: the store's route segment, after `/:lang`. */
export const STORE_PATH = 'store';
