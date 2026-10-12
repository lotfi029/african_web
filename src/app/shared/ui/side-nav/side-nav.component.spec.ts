import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SideNavComponent, sectionsFrom, splitMatch, type SideNavEntry } from './side-nav.component';

// C2 (docs/39 P2 item 9): collapsible groups + a filter box, opt-in so the
// public library/governance pages (both flags false) render the untouched
// @else branch. These cover sectionsFrom's pure regrouping and the
// component's own open/closed + filter + persistence behaviour.

function entries(): SideNavEntry[] {
  return [
    { routerLink: ['/admin', 'hero'], label: 'Hero', group: 'Home', groupKey: 'home', groupIcon: 'home' },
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

  it('the public rail marks a zero count (faded pill, plan §7.2)', () => {
    const fixture = TestBed.createComponent(SideNavComponent);
    fixture.componentRef.setInput('entries', [{ routerLink: ['/a'], label: 'A', count: 0 }, { routerLink: ['/b'], label: 'B', count: 3 }]);
    fixture.detectChanges();
    const pills = Array.from(fixture.nativeElement.querySelectorAll('.sidenav a .n')) as HTMLElement[];
    expect(pills.map((p) => p.classList.contains('zero'))).toEqual([true, false]);
  });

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

  // Doc 46 D3: the redesign's markup and search behaviour.
  describe('doc 46 redesign', () => {
    it('group rows are buttons with an icon, aria-expanded and aria-controls pointing at their item list', async () => {
      await TestBed.inject(Router).navigateByUrl('/admin/library/audios');
      const fixture = setup();
      await fixture.whenStable();
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      const [home, library] = [...el.querySelectorAll<HTMLButtonElement>('.sidenav-grp-btn')];
      expect(home.getAttribute('aria-expanded')).toBe('false');
      expect(library.getAttribute('aria-expanded')).toBe('true');
      expect(home.querySelector('app-icon.gico')).not.toBeNull();
      const list = el.querySelector('#' + home.getAttribute('aria-controls'));
      expect(list).not.toBeNull();
      expect(list!.classList.contains('shut')).toBe(true);
      // Doc 50 §8.2: hidden by `.shut` (visibility:hidden), not `inert` —
      // the rail shows every group's items, which an attribute set from
      // open/closed state would leave unclickable.
      expect(list!.hasAttribute('inert')).toBe(false);
    });

    it('gives every admin link an aria-label (the rail shows icons only), with its count', () => {
      const fixture = TestBed.createComponent(SideNavComponent);
      fixture.componentRef.setInput('entries', [{ routerLink: ['/admin', 'news'], label: 'News', count: 4, icon: 'file' }, ...entries()]);
      fixture.componentRef.setInput('collapsible', true);
      fixture.componentRef.setInput('filterable', true);
      fixture.detectChanges();
      const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.nv-link')];
      expect(links.length).toBe(5);
      expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['News (4)', 'Hero', 'Stats', 'Audio', 'Video']);
    });

    it('opens the active group on arrival and reveals its row inside the nav list only', async () => {
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/admin/hero');
      const fixture = setup();
      await fixture.whenStable();
      const nav = fixture.componentInstance;
      expect(nav.isOpen('home')).toBe(true);
      expect(nav.isOpen('library')).toBe(false);

      await router.navigateByUrl('/admin/library/videos');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(nav.isOpen('library')).toBe(true);
      const active = (fixture.nativeElement as HTMLElement).querySelector('a.nv-link.on');
      expect(active?.getAttribute('aria-current')).toBe('page');

      // A scrollable list with the active row below its visible box: only the
      // list scrolls, never the window.
      const scroller = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.nv-scroll')!;
      scroller.style.overflowY = 'auto';
      Object.defineProperty(scroller, 'scrollHeight', { value: 1000, configurable: true });
      Object.defineProperty(scroller, 'clientHeight', { value: 200, configurable: true });
      scroller.getBoundingClientRect = () => ({ top: 100, bottom: 300 }) as DOMRect;
      active!.getBoundingClientRect = () => ({ top: 400, bottom: 440 }) as DOMRect;
      const windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
      nav.revealActive();
      expect(scroller.scrollTop).toBe(140);
      expect(windowScroll).not.toHaveBeenCalled();
      windowScroll.mockRestore();
    });

    it('marks the active item with aria-current="page"', async () => {
      await TestBed.inject(Router).navigateByUrl('/admin/library/audios');
      const fixture = setup();
      await fixture.whenStable();
      fixture.detectChanges();
      const current = [...fixture.nativeElement.querySelectorAll('a[aria-current="page"]')] as HTMLElement[];
      expect(current.map((a) => a.textContent!.trim())).toEqual(['Audio']);
    });

    it('an overview link that prefixes every other screen is only active on its own page', async () => {
      await TestBed.inject(Router).navigateByUrl('/admin/hero');
      const fixture = TestBed.createComponent(SideNavComponent);
      fixture.componentRef.setInput('entries', [{ routerLink: ['/admin'], label: 'Overview' }, ...entries()]);
      fixture.componentRef.setInput('collapsible', true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const current = [...fixture.nativeElement.querySelectorAll('a.on')] as HTMLElement[];
      expect(current.map((a) => a.textContent!.trim())).toEqual(['Hero']);
    });

    it('filtering with no match shows the empty state, and the clear button empties the box', () => {
      const fixture = setup();
      fixture.componentInstance.filterQuery.set('zzz');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.nv-empty')?.textContent?.trim()).toBeTruthy();
      el.querySelector<HTMLButtonElement>('.nv-clear')!.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.filterQuery()).toBe('');
      expect(el.querySelector('.nv-empty')).toBeNull();
      expect(el.querySelector('.nv-clear')).toBeNull();
    });

    it('highlights the matched part of a label', () => {
      const fixture = setup();
      fixture.componentInstance.filterQuery.set('aud');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('mark')?.textContent).toBe('Aud');
      expect(splitMatch('Audio audit', 'aud')).toEqual([
        { text: 'Aud', hit: true },
        { text: 'io ', hit: false },
        { text: 'aud', hit: true },
        { text: 'it', hit: false },
      ]);
    });

    it('Esc clears the search without closing the drawer, and passes through once it is empty', () => {
      const fixture = setup();
      const input: HTMLInputElement = fixture.nativeElement.querySelector('.sidenav-filter-input');
      let reachedDocument = 0;
      const onDoc = () => reachedDocument++;
      document.addEventListener('keydown', onDoc);
      try {
        fixture.componentInstance.filterQuery.set('aud');
        fixture.detectChanges();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(fixture.componentInstance.filterQuery()).toBe('');
        expect(reachedDocument).toBe(0);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(reachedDocument).toBe(1);
      } finally {
        document.removeEventListener('keydown', onDoc);
      }
    });

    it('"/" focuses the search unless you are typing in a field', () => {
      const fixture = setup();
      const input: HTMLInputElement = fixture.nativeElement.querySelector('.sidenav-filter-input');
      // jsdom has no layout; pretend the box is on screen.
      input.getClientRects = () => [{}] as unknown as DOMRectList;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      expect(document.activeElement).toBe(input);

      const other = document.createElement('textarea');
      document.body.appendChild(other);
      other.focus();
      other.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      expect(document.activeElement).toBe(other);
      other.remove();
    });
  });
});
