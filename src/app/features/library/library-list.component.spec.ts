import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LibraryListComponent } from './library-list.component';
import { SeoService } from '../../core/seo.service';
import type { Language, LibraryItem, Paginated } from '../../core/api-types.public';

const LANGUAGES: Language[] = [
  { id: '1', code: 'ha', name: 'Hausa (ar)', nativeName: 'Hausa', direction: 'ltr', url: null, sortOrder: 1, libraryCounts: { audio: 1, video: 1, podcast: 0, image: 0 } },
  { id: '2', code: 'am', name: 'Amharic (ar)', nativeName: 'አማርኛ', direction: 'ltr', url: null, sortOrder: 2, libraryCounts: { audio: 1, video: 1, podcast: 0, image: 0 } },
  { id: '3', code: 'en', name: 'English (ar)', nativeName: 'English', direction: 'ltr', url: null, sortOrder: 3, libraryCounts: { audio: 1, video: 1, podcast: 0, image: 0 } },
];

// Plan D12/B2/B3: two behaviours with no visual signature of their own —
// each only shows up as "the wrong pills" or "the wrong list under the
// right pill" after a specific navigation sequence, not as a static
// screenshot.

function libraryItem(id: string, languageCode: string): LibraryItem {
  return {
    id,
    type: 'audio',
    slug: id,
    title: id,
    nativeTitle: null,
    description: null,
    languageCode,
    presenter: null,
    series: null,
    episodeNo: null,
    durationSeconds: null,
    publishedOn: null,
    coverAsset: null,
    sourceType: 'upload',
    sourceUrl: null,
    embedUrl: null,
    isAvailable: true,
  };
}

function page(items: LibraryItem[], total = items.length): Paginated<LibraryItem> {
  return { data: items, total, page: 1, limit: 24 };
}

describe('LibraryListComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  // Plan L5: the component now also reads route.data for the shared /home
  // resolver payload (side-nav counts) the same way governance.component.ts
  // already does — a route mock with no data$ at all, as this one used to
  // be, no longer reflects what app.routes.ts actually provides on the
  // parent :lang route (resolve: { home: homeResolver }, inherited via
  // paramsInheritanceStrategy: 'always').
  let data$: BehaviorSubject<Record<string, unknown>>;
  let httpMock: HttpTestingController;

  function setType(type: string) {
    paramMap$.next(convertToParamMap({ type }));
  }

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ type: 'audios' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    data$ = new BehaviorSubject<Record<string, unknown>>({ home: null });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SeoService, useValue: { set: () => {} } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$, queryParamMap: queryParamMap$, data: data$, snapshot: { paramMap: convertToParamMap({}) } },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // Also flushes /languages, which the component fetches unconditionally.
  function flushLanguages() {
    const req = httpMock.match((r) => r.url === '/api/v1/languages')[0];
    req?.flush(LANGUAGES);
  }

  it('scopes the language facet per type, and restores it when switching back (plan B2)', () => {
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    flushLanguages();

    httpMock.expectOne((r) => r.url === '/api/v1/library/audios').flush(page([libraryItem('a1', 'ha'), libraryItem('a2', 'am')]));
    fixture.detectChanges();
    expect(fixture.componentInstance.langPills().map((p) => p.code).sort()).toEqual(['am', 'ha']);

    // Switch to videos: audios' facet codes (ha, am) must not leak in —
    // this is the exact H2 bug (a flat, unkeyed facet set) if it
    // regresses.
    setType('videos');
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/v1/library/videos').flush(page([libraryItem('v1', 'en')]));
    fixture.detectChanges();
    expect(fixture.componentInstance.langPills().map((p) => p.code)).toEqual(['en']);

    // Switch back to audios: its own facet codes must have been kept,
    // not wiped by the type change (the union is per-type, not cleared
    // on every switch). Asserted before the resulting re-fetch below
    // even resolves, since the cached facet set from the first audios
    // fetch is what's supposed to survive independently of it.
    setType('audios');
    fixture.detectChanges();
    expect(fixture.componentInstance.langPills().map((p) => p.code).sort()).toEqual(['am', 'ha']);

    // The type change also re-fetches (constructor effect) — flush it so
    // no request is left pending for afterEach's verify().
    httpMock.expectOne((r) => r.url === '/api/v1/library/audios').flush(page([libraryItem('a1', 'ha'), libraryItem('a2', 'am')]));
  });

  it('drops a superseded response instead of showing the wrong list under the right pill (plan B3/H3)', () => {
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    flushLanguages();

    const firstReq = httpMock.expectOne((r) => r.url === '/api/v1/library/audios');

    // Navigate away before the first request resolves — the component is
    // reused (not destroyed) for this transition, matching how
    // /library/:type actually behaves in the app.
    setType('videos');
    fixture.detectChanges();
    const secondReq = httpMock.expectOne((r) => r.url === '/api/v1/library/videos');

    // Respond to the newer request first, then let the stale one land
    // after it — the out-of-order case the guard exists for.
    secondReq.flush(page([libraryItem('v1', 'en')]));
    fixture.detectChanges();
    firstReq.flush(page([libraryItem('a1', 'ha'), libraryItem('a2', 'am')]));
    fixture.detectChanges();

    // The stale audios response must not have overwritten the videos
    // list that's actually current.
    expect(fixture.componentInstance.items().map((i) => i.id)).toEqual(['v1']);
  });
  // docs/42 §5: arriving from a language chip (?itemLang=ha) the heading
  // names the language, a chip clears the filter, and the type links in the
  // side nav keep the filter.
  it('names the filtered language in the heading, with a chip that clears it', () => {
    queryParamMap$.next(convertToParamMap({ itemLang: 'ha' }));
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    flushLanguages();
    httpMock.expectOne((r) => r.url === '/api/v1/library/audios').flush(page([libraryItem('a1', 'ha')]));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ph h1')?.textContent).toContain('Hausa');
    const chip = el.querySelector<HTMLButtonElement>('.ph .lib-lang-chip');
    expect(chip).not.toBeNull();

    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    chip!.click();
    expect(nav).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { itemLang: null }, queryParamsHandling: 'merge' }));
  });

  it('shows the plain heading without a filter', () => {
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    flushLanguages();
    httpMock.expectOne((r) => r.url === '/api/v1/library/audios').flush(page([]));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.ph .lib-lang-chip')).toBeNull();
  });

  it('keeps ?itemLang= on the side-nav type links', () => {
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    flushLanguages();
    httpMock.expectOne((r) => r.url === '/api/v1/library/audios').flush(page([]));
    expect(fixture.componentInstance.sideNavEntries().every((e) => e.queryParamsHandling === 'preserve')).toBe(true);
  });
});
