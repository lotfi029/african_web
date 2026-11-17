import type { Language } from './api-types.public';

// Fixed route shapes — not fetched from the API. Six library types and the
// governance pages (GOVERNANCE_NAV below). The first four are the media
// catalogue (GET /library/:type); books and files (API 021) are documents
// (GET /library-documents/:type) — see LIBRARY_DOCUMENT_SLUGS.
export const LIBRARY_TYPES = ['audios', 'videos', 'podcasts', 'images', 'books', 'files'] as const;
export type LibrarySlug = (typeof LIBRARY_TYPES)[number];

/** The library pages backed by GET /library-documents/:type rather than GET /library/:type. */
export const LIBRARY_DOCUMENT_SLUGS: ReadonlySet<LibrarySlug> = new Set<LibrarySlug>(['books', 'files']);
export type LibraryDocumentSlug = 'books' | 'files';
export function isLibraryDocumentSlug(slug: LibrarySlug): slug is LibraryDocumentSlug {
  return LIBRARY_DOCUMENT_SLUGS.has(slug);
}

// The public list route takes this plural slug (`/library/audios`), but
// HomePayload.library.counts (plan L5) is keyed by the DB's singular enum
// (LibraryItemType, api-types.public.ts) — a genuine naming mismatch
// between the two layers, not a typo either side can just drop.
export const LIBRARY_TYPE_BY_SLUG: Record<LibrarySlug, 'audio' | 'video' | 'podcast' | 'image' | 'book' | 'file'> = {
  audios: 'audio',
  videos: 'video',
  podcasts: 'podcast',
  images: 'image',
  books: 'book',
  files: 'file',
};

/**
 * Doc 52 §1.1: every governance page's route segment (after
 * `/:lang/governance/`). `general-assembly` is the assembly's hub page;
 * licensing is its own page (doc 46 F1), routed before `governance/:sub`.
 */
export type GovSlug =
  | 'general-assembly'
  | 'assembly-members'
  | 'assembly-meetings'
  | 'board-members'
  | 'board-meetings'
  | 'plans'
  | 'strategic-plans'
  | 'financial-reports'
  | 'reports'
  | 'policies'
  | 'regulations'
  | 'committees'
  | 'governance'
  | 'licensing';

/** A page in the governance menu; `children` are shown indented under it. */
export interface GovNavNode {
  slug: GovSlug;
  children?: GovSlug[];
}

export interface GovNavGroup {
  key: 'bodies' | 'docs';
  nodes: GovNavNode[];
}

/**
 * Doc 52 §1.1: the one source the header dropdown, the phone panel, the
 * footer and the governance side nav all render, so they can't drift
 * apart. Bodies first (the assembly hub with its two pages), then the
 * document pages in the register's own order (doc 51 §1.1).
 */
export const GOVERNANCE_NAV: readonly GovNavGroup[] = [
  {
    key: 'bodies',
    nodes: [{ slug: 'general-assembly', children: ['assembly-members', 'assembly-meetings'] }, { slug: 'board-members' }, { slug: 'board-meetings' }],
  },
  {
    key: 'docs',
    nodes: [
      { slug: 'plans' },
      { slug: 'strategic-plans' },
      { slug: 'financial-reports' },
      { slug: 'reports' },
      { slug: 'policies' },
      { slug: 'regulations' },
      { slug: 'committees' },
      // Doc 51 D1: the old حوكمة category stays, last.
      { slug: 'governance' },
      { slug: 'licensing' },
    ],
  },
];

/** One governance page in menu order, with whether it sits under a parent. */
export interface GovNavItem {
  slug: GovSlug;
  group: GovNavGroup['key'];
  /** True for a child (indented under its parent). */
  sub: boolean;
}

/** GOVERNANCE_NAV flattened in display order: parent, then its children. */
export function governanceItems(): GovNavItem[] {
  return GOVERNANCE_NAV.flatMap((group) =>
    group.nodes.flatMap((node) => [
      { slug: node.slug, group: group.key, sub: false },
      ...(node.children ?? []).map((slug) => ({ slug, group: group.key, sub: true })),
    ]),
  );
}

export const MEMBER_BODY_SLUGS: Record<string, 'assembly' | 'board'> = {
  'assembly-members': 'assembly',
  'board-members': 'board',
};
export const MEETING_BODY_SLUGS: Record<string, 'assembly' | 'board'> = {
  'assembly-meetings': 'assembly',
  'board-meetings': 'board',
};
/** Doc 51 §1.1: the eight document pages — any of these loads /governance/documents/:slug. */
export const DOCUMENT_CATEGORY_SLUGS = new Set<string>([
  'plans',
  'strategic-plans',
  'financial-reports',
  'reports',
  'policies',
  'regulations',
  'committees',
  'governance',
]);
/** Doc 52 §1.4: the hub page a child page sits under (assembly members/meetings → general-assembly), else null. */
export function hubOf(slug: GovSlug): GovSlug | null {
  for (const group of GOVERNANCE_NAV) for (const node of group.nodes) if (node.children?.includes(slug)) return node.slug;
  return null;
}

/** Doc 52 §1.1: a hub page → the governance body (API slug) it shows. */
export const BODY_HUB_SLUGS: Record<string, 'assembly' | 'board'> = { 'general-assembly': 'assembly' };

/**
 * Library redesign: the library's route segments — `all` (every type in one
 * list, the page a language chip opens) followed by the six types.
 */
export const LIBRARY_SECTIONS = ['all', ...LIBRARY_TYPES] as const;
export type LibrarySection = (typeof LIBRARY_SECTIONS)[number];
export function isLibrarySection(value: string | null | undefined): value is LibrarySection {
  return (LIBRARY_SECTIONS as readonly string[]).includes(value ?? '');
}

/**
 * Where a language chip (home strip, gate page, footer, a Beneficiaries
 * post's language chip) leads: that language's whole library — `all`,
 * filtered by `?itemLang=` — whenever it has anything published in any of
 * the six types, books and files included; `null` (shown as "soon") when it
 * has nothing yet. Shared so every chip agrees about the same language.
 *
 * Before the redesign this skipped books and files, and the API didn't count
 * them either, so a language whose only content was a book read "soon".
 * Tolerates a missing `libraryCounts` (an older API) as "nothing yet".
 */
export function targetFor(lang: Pick<Language, 'libraryCounts'>): LibrarySection | null {
  const counts = lang.libraryCounts as Partial<Record<string, number>> | undefined;
  if (!counts) return null;
  const total = LIBRARY_TYPES.reduce((sum, slug) => sum + (counts[LIBRARY_TYPE_BY_SLUG[slug]] ?? 0), 0);
  return total > 0 ? 'all' : null;
}

/**
 * Doc 50 §7.1: the main navigation, in order. The desktop nav and the
 * phone panel both render this one array, so the two can't drift apart.
 * The dropdowns are placeholders here; their menus stay in the header
 * (ABOUT_NAV below, LIBRARY_TYPES and GOVERNANCE_NAV above). Adding a top-level entry
 * (News, later) is one line here plus its `nav.*` label.
 */
export type MainNavKey = 'home' | 'about' | 'library' | 'governance' | 'beneficiaries' | 'partners' | 'contact';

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
  | { key: 'about' | 'library' | 'governance'; kind: 'dropdown' };

export const MAIN_NAV: readonly MainNavEntry[] = [
  { key: 'home', kind: 'link', path: [], active: 'exact' },
  // 018: «من نحن» is a dropdown — the about page, the vision, the org structure and the licences.
  { key: 'about', kind: 'dropdown' },
  { key: 'library', kind: 'dropdown' },
  { key: 'governance', kind: 'dropdown' },
  // The existing Beneficiaries page (posts and attachments), not the
  // language gateway — that keeps its own `nav.gate` CTA in the phone panel.
  { key: 'beneficiaries', kind: 'link', path: ['beneficiaries'], active: 'prefix' },
  // Doc 52 §3.3 (D6): partners get a top-level entry, after Beneficiaries.
  { key: 'partners', kind: 'link', path: ['partners'], active: 'prefix' },
  // Doc 46 F2: a real page rather than the home page's #contact anchor.
  { key: 'contact', kind: 'link', path: ['contact'], active: 'prefix' },
];

/**
 * 018: the «من نحن» menu (header dropdown, phone panel). «عن الجمعية» is the
 * /about page (it used to be the home page's #about section); the org
 * structure has its own page. «الرؤية» (/about/vision) is deliberately not
 * listed: it is reached from the /about page only. As on ta3lom,
 * the licences page is listed here too (same URL as under «الحوكمة», where
 * it stays).
 */
export const ABOUT_NAV: readonly { key: 'about' | 'vision' | 'org' | 'licences'; path: readonly string[]; fragment?: string }[] = [
  { key: 'about', path: ['about'] },
  { key: 'org', path: ['about', 'org-structure'] },
  { key: 'licences', path: ['governance', 'licensing'] },
];

/** Doc 50 §7.3: the store's route segment, after `/:lang`. */
export const STORE_PATH = 'store';
