import { describe, expect, it } from 'vitest';
import { ABOUT_NAV, DOCUMENT_CATEGORY_SLUGS, GOVERNANCE_NAV, LIBRARY_TYPES, LIBRARY_TYPE_BY_SLUG, MAIN_NAV, governanceItems, hubOf, isLibraryDocumentSlug, targetFor } from './nav-data';
import type { Language } from './api-types.public';

// Library redesign: a language chip opens that language's whole library
// (`all`) when it has anything in any of the six types; otherwise "soon".
describe('targetFor', () => {
  const counts = (c: Partial<Record<'audio' | 'video' | 'podcast' | 'image' | 'book' | 'file', number>>): Pick<Language, 'libraryCounts'> => ({
    libraryCounts: { audio: 0, video: 0, podcast: 0, image: 0, ...c },
  });

  it('opens the whole library for a language with media items', () => {
    expect(targetFor(counts({ audio: 3, video: 2 }))).toBe('all');
    expect(targetFor(counts({ image: 1 }))).toBe('all');
  });

  it('counts books and files too (they used to read "soon")', () => {
    expect(targetFor(counts({ book: 1 }))).toBe('all');
    expect(targetFor(counts({ file: 2 }))).toBe('all');
  });

  it('returns null for a language with nothing published', () => {
    expect(targetFor(counts({}))).toBeNull();
  });

  it('returns null when the API sends no libraryCounts', () => {
    expect(targetFor({} as Pick<Language, 'libraryCounts'>)).toBeNull();
  });
});

describe('MAIN_NAV (doc 50 §7.1)', () => {
  it('is in the agreed order', () => {
    expect(MAIN_NAV.map((e) => e.key)).toEqual(['home', 'about', 'library', 'governance', 'beneficiaries', 'partners', 'contact']);
  });

  it('every link has an active state; Home matches exactly', () => {
    // 018: «من نحن» (the one fragment link) became a dropdown.
    const links = MAIN_NAV.filter((e) => e.kind === 'link');
    expect(links.filter((e) => e.active === null).map((e) => e.key)).toEqual([]);
    expect(links.find((e) => e.key === 'home')?.active).toBe('exact');
  });
});

// Doc 52 §1.1: the governance menu tree — one source for header, panel, footer and side nav.
// 018: «من نحن» is a dropdown — the about page, the vision, the org structure and the licences.
describe('ABOUT_NAV', () => {
  it('lists the about page, the org structure and the licences — not the vision, which /about links to', () => {
    expect(MAIN_NAV.find((e) => e.key === 'about')?.kind).toBe('dropdown');
    expect(ABOUT_NAV.map((e) => e.key)).toEqual(['about', 'org', 'licences']);
    expect(ABOUT_NAV[0].path).toEqual(['about']);
    expect(ABOUT_NAV[0].fragment).toBeUndefined();
    expect(ABOUT_NAV[1].path).toEqual(['about', 'org-structure']);
    expect(ABOUT_NAV[2].path).toEqual(['governance', 'licensing']);
  });
});

describe('library documents', () => {
  it('adds books and files after the four media types', () => {
    expect(LIBRARY_TYPES).toEqual(['audios', 'videos', 'podcasts', 'images', 'books', 'files']);
    expect(LIBRARY_TYPE_BY_SLUG.books).toBe('book');
    expect(isLibraryDocumentSlug('files')).toBe(true);
    expect(isLibraryDocumentSlug('videos')).toBe(false);
  });

  it('sends a language chip with only books or files to that language\'s library', () => {
    expect(targetFor({ libraryCounts: { audio: 0, video: 0, podcast: 0, image: 0, book: 3 } })).toBe('all');
  });
});

describe('GOVERNANCE_NAV', () => {
  it('lists every governance page exactly once', () => {
    const slugs = governanceItems().map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toHaveLength(14);
  });

  it('nests the assembly members and meetings under the hub', () => {
    const hub = GOVERNANCE_NAV[0].nodes[0];
    expect(hub.slug).toBe('general-assembly');
    expect(hub.children).toEqual(['assembly-members', 'assembly-meetings']);
    expect(governanceItems().filter((i) => i.sub).map((i) => i.slug)).toEqual(['assembly-members', 'assembly-meetings']);
  });

  it('orders the document pages like the register (doc 51 §1.1), licensing last', () => {
    const docs = GOVERNANCE_NAV.find((g) => g.key === 'docs')!.nodes.map((n) => n.slug);
    expect(docs).toEqual(['plans', 'strategic-plans', 'financial-reports', 'reports', 'policies', 'regulations', 'committees', 'governance', 'licensing']);
    expect([...DOCUMENT_CATEGORY_SLUGS]).toEqual(docs.slice(0, 8));
  });
});

describe('hubOf', () => {
  it('maps a hub child to its hub and anything else to null', () => {
    expect(hubOf('assembly-members')).toBe('general-assembly');
    expect(hubOf('assembly-meetings')).toBe('general-assembly');
    expect(hubOf('board-members')).toBeNull();
    expect(hubOf('general-assembly')).toBeNull();
  });
});
