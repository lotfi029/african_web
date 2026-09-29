import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SideNavComponent, sectionsFrom, type SideNavEntry } from './side-nav.component';

// C2 (docs/39 P2 item 9): collapsible groups + a filter box, opt-in so the
// public library/governance pages (both flags false) render the untouched
// @else branch. These cover sectionsFrom's pure regrouping and the
// component's own open/closed + filter + persistence behaviour.

function entries(): SideNavEntry[] {
  return [
    { routerLink: ['/admin', 'hero'], label: 'Hero', group: 'Home', groupKey: 'home' },
    { routerLink: ['/admin', 'stats'], label: 'Stats' },
    { routerLink: ['/admin', 'library', 'audios'], label: 'Audio', group: 'Library', groupKey: 'library' },
    { routerLink: ['/admin', 'library', 'videos'], label: 'Video' },
  ];
}

describe('sectionsFrom', () => {
  it('rebuilds full groups from the flat marker-on-first-entry shape', () => {
    const sections = sectionsFrom(entries());
    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({ key: 'home', label: 'Home' });
    expect(sections[0].entries.map((e) => e.label)).toEqual(['Hero', 'Stats']);
    expect(sections[1]).toMatchObject({ key: 'library', label: 'Library' });
    expect(sections[1].entries.map((e) => e.label)).toEqual(['Audio', 'Video']);
  });

  it('falls back to the label itself as the key when no groupKey is given', () => {
    const sections = sectionsFrom([{ routerLink: ['/x'], label: 'X', group: 'G' }]);
    expect(sections[0].key).toBe('G');
  });

  it('buckets entries with no leading group marker (e.g. "overview") into their own section', () => {
    const sections = sectionsFrom([{ routerLink: ['/admin'], label: 'Overview' }]);
    expect(sections).toHaveLength(1);
    expect(sections[0].label).toBeNull();
  });
});

describe('SideNavComponent', () => {
  const STORAGE_KEY = 'adm-nav-test';

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }])] });
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
  });

  function setup(overrides: Partial<Record<'collapsible' | 'filterable' | 'storageKey', unknown>> = {}) {
    const fixture = TestBed.createComponent(SideNavComponent);
    fixture.componentRef.setInput('entries', entries());
    fixture.componentRef.setInput('collapsible', overrides.collapsible ?? true);
    fixture.componentRef.setInput('filterable', overrides.filterable ?? true);
    fixture.componentRef.setInput('storageKey', overrides.storageKey ?? STORAGE_KEY);
    fixture.detectChanges();
    return fixture;
  }

  it('when collapsible and filterable are both false, every group is open (the @else branch has no concept of closed)', () => {
    const fixture = setup({ collapsible: false, filterable: false });
    expect(fixture.componentInstance.isOpen('home')).toBe(true);
    expect(fixture.componentInstance.isOpen('library')).toBe(true);
  });

  it('closed groups start closed except the one holding the active route', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = setup();

    expect(fixture.componentInstance.isOpen('library')).toBe(true); // active route
    expect(fixture.componentInstance.isOpen('home')).toBe(false);
  });

  it('picks the longest matching link, not the first, so an ungrouped overview-style "/admin" entry does not steal every other route\'s active group', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = TestBed.createComponent(SideNavComponent);
    // An ungrouped entry whose own routerLink prefix-matches every other
    // route too (exactly Overview's real '/admin' link) -- placed first,
    // the way buildAdminNav's own output always does.
    fixture.componentRef.setInput('entries', [{ routerLink: ['/admin'], label: 'Overview' }, ...entries()]);
    fixture.componentRef.setInput('collapsible', true);
    fixture.componentRef.setInput('filterable', true);
    fixture.componentRef.setInput('storageKey', STORAGE_KEY);
    fixture.detectChanges();

    expect(fixture.componentInstance.activeSectionKey()).toBe('library');
  });

  it('toggleGroup flips a group open, and persists it under storageKey', () => {
    const fixture = setup();
    expect(fixture.componentInstance.isOpen('home')).toBe(false);

    fixture.componentInstance.toggleGroup('home');

    expect(fixture.componentInstance.isOpen('home')).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(['home']);
  });

  // docs/42 §1a: the active group used to be forced open forever, so
  // clicking its header flipped the stored state but nothing changed.
  it('clicking the header of the group you are in collapses it', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = setup();
    expect(fixture.componentInstance.isOpen('library')).toBe(true);

    fixture.componentInstance.toggleGroup('library');
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen('library')).toBe(false);
  });

  it('a collapsed active group stays collapsed while you move between its own screens', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = setup();
    fixture.componentInstance.toggleGroup('library');

    await router.navigateByUrl('/admin/library/videos');
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen('library')).toBe(false);
  });

  it('navigating into another group opens it, and leaves the one you came from as it was', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = setup();
    expect(fixture.componentInstance.isOpen('home')).toBe(false);

    await router.navigateByUrl('/admin/hero');
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen('home')).toBe(true);
    expect(fixture.componentInstance.isOpen('library')).toBe(true);
  });

  it('merges the persisted groups with the active one instead of replacing it', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(['home']));
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/library/audios');
    const fixture = setup();

    expect(fixture.componentInstance.isOpen('home')).toBe(true);
    expect(fixture.componentInstance.isOpen('library')).toBe(true);
  });

  it('restores persisted open groups on a fresh instance', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(['library']));
    const fixture = setup();

    expect(fixture.componentInstance.isOpen('library')).toBe(true);
  });

  it('does not throw when localStorage is unavailable (private browsing)', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('SecurityError: access denied');
      },
    });
    try {
      expect(() => setup()).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });

  it('filtering hides non-matching entries and empty groups, and expands every remaining group', () => {
    const fixture = setup();
    fixture.componentInstance.filterQuery.set('audio');

    const sections = fixture.componentInstance.filteredSections();
    expect(sections).toHaveLength(1);
    expect(sections[0].key).toBe('library');
    expect(sections[0].entries.map((e) => e.label)).toEqual(['Audio']);
    expect(fixture.componentInstance.isOpen('library')).toBe(true);
    expect(fixture.componentInstance.isOpen('home')).toBe(true); // every group expands while filtering
  });

  it('clearing the filter query restores the normal open/closed state', () => {
    const fixture = setup();
    fixture.componentInstance.filterQuery.set('audio');
    fixture.componentInstance.filterQuery.set('');

    expect(fixture.componentInstance.isOpen('home')).toBe(false);
  });
});
