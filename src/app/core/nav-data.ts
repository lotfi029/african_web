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
