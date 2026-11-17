import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LibraryListComponent } from './library-list.component';
import { SeoService } from '../../core/seo.service';
import type { Language, LibraryDocument, LibraryFeedRow, LibraryItem, Paginated } from '../../core/api-types.public';

const LANGUAGES: Language[] = [
  { id: '1', code: 'ha', name: 'Hausa (ar)', nativeName: 'Hausa', direction: 'ltr', url: null, sortOrder: 1, libraryCounts: { audio: 2, video: 1, podcast: 0, image: 0, book: 1, file: 0 } },
  { id: '2', code: 'am', name: 'Amharic (ar)', nativeName: 'አማርኛ', direction: 'ltr', url: null, sortOrder: 2, libraryCounts: { audio: 0, video: 0, podcast: 0, image: 0, book: 2, file: 0 } },
  { id: '3', code: 'so', name: 'Somali (ar)', nativeName: 'Soomaali', direction: 'ltr', url: null, sortOrder: 3, libraryCounts: { audio: 0, video: 0, podcast: 0, image: 0 } },
];

function item(id: string, languageCode = 'ha'): LibraryItem {
  return {
    id, type: 'audio', slug: id, title: id, nativeTitle: null, description: null, languageCode, presenter: null, series: null, episodeNo: null,
    durationSeconds: 600, publishedOn: null, coverAsset: null, sourceType: 'soundcloud', sourceUrl: null, embedUrl: null, isAvailable: true,
  };
}
function doc(id: string): LibraryDocument {
  return { id, type: 'book', slug: id, title: id, description: null, author: null, languageCode: 'am', coverAsset: null, fileAsset: null, externalUrl: 'https://example.org', url: 'https://example.org', isExternal: true, sortOrder: 0 };
}
const page = <T>(data: T[], total = data.length): Paginated<T> => ({ data, total, page: 1, limit: 24 });

describe('LibraryListComponent (library redesign, option D)', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let httpMock: HttpTestingController;

  const go = (type: string, query: Record<string, string> = {}) => {
    paramMap$.next(convertToParamMap({ type }));
    queryParamMap$.next(convertToParamMap(query));
  };

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ type: 'all' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SeoService, useValue: { set: () => {} } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$, queryParamMap: queryParamMap$, data: new BehaviorSubject({ home: null }), snapshot: { paramMap: convertToParamMap({}) } },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function create() {
    const fixture = TestBed.createComponent(LibraryListComponent);
    fixture.detectChanges();
    httpMock.match((r) => r.url === '/api/v1/languages')[0]?.flush(LANGUAGES);
    return fixture;
  }

  it('reads "all" from the cross-type feed, newest first', () => {
    const fixture = create();
    const req = httpMock.expectOne((r) => r.url === '/api/v1/library/all');
    expect(req.request.params.get('sort')).toBe('newest');
    req.flush(page<LibraryFeedRow>([{ kind: 'item', ...item('a1') }, { kind: 'document', ...doc('b1') }]));
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().map((r) => r.kind)).toEqual(['item', 'document']);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('app-library-card').length).toBe(2);
  });

  it('reads books from the documents endpoint and tags them as documents, without a length filter', () => {
    go('books', { dur: 'short' });
    const fixture = create();
    const req = httpMock.expectOne((r) => r.url === '/api/v1/library-documents/books');
    expect(req.request.params.has('dur')).toBe(false);
    expect(req.request.params.get('sort')).toBe('editor');
    req.flush(page([doc('b1')]));
    fixture.detectChanges();
    expect(fixture.componentInstance.rows()[0].kind).toBe('document');
    expect(fixture.componentInstance.timed()).toBe(false);
  });

  it('sends the URL filters to the API', () => {
    go('audios', { itemLang: 'ha', q: 'دروس', sort: 'title', dur: 'long,short,bogus' });
    create();
    const req = httpMock.expectOne((r) => r.url === '/api/v1/library/audios');
    expect(req.request.params.get('itemLang')).toBe('ha');
    expect(req.request.params.get('q')).toBe('دروس');
    expect(req.request.params.get('sort')).toBe('title');
    expect(req.request.params.get('dur')).toBe('short,long');
    req.flush(page([]));
  });

  it('does not search with fewer than 3 letters, and says so', () => {
    go('all', { q: 'ab' });
    const fixture = create();
    const req = httpMock.expectOne((r) => r.url === '/api/v1/library/all');
    expect(req.request.params.has('q')).toBe(false);
    req.flush(page([]));
    fixture.detectChanges();
    expect(fixture.componentInstance.searchTooShort()).toBe(true);
  });

  it('drops a superseded response instead of showing the wrong list (plan B3/H3)', () => {
    const fixture = create();
    const first = httpMock.expectOne((r) => r.url === '/api/v1/library/all');
    go('videos');
    fixture.detectChanges();
    const second = httpMock.expectOne((r) => r.url === '/api/v1/library/videos');
    second.flush(page([{ ...item('v1'), type: 'video' as const }]));
    first.flush(page<LibraryFeedRow>([{ kind: 'item', ...item('a1') }]));
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().map((r) => r.id)).toEqual(['v1']);
  });

  it('names the filtered language and offers to clear it', () => {
    go('all', { itemLang: 'am' });
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/v1/library/all').flush(page([]));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('አማርኛ');
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('.lh-lang')!.click();
    expect(nav).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { itemLang: null }, queryParamsHandling: 'merge' }));
  });

  it('lists only languages with content in the section, books and files included', () => {
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/v1/library/all').flush(page([]));
    fixture.detectChanges();
    expect(fixture.componentInstance.languageOptions().map((l) => [l.code, l.count])).toEqual([
      ['ha', 4],
      ['am', 2],
    ]);
  });

  it('redirects an unknown section to "all", keeping the filters', () => {
    go('nonsense', { itemLang: 'ha' });
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    create();
    expect(nav).toHaveBeenCalledWith(['/', 'ar', 'library', 'all'], expect.objectContaining({ queryParamsHandling: 'preserve', replaceUrl: true }));
    httpMock.match(() => true).forEach((r) => r.flush(page([])));
  });
});
