import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpParams, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { localeInterceptor } from './locale.interceptor';
import { LocaleService } from '../locale.service';

// Plan D12: the collision this interceptor guards against (plan A2) has no
// visual signature either — it silently overwrote a caller's own `lang`
// param, which only ever showed up as "the filter pill does nothing."
describe('localeInterceptor', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([localeInterceptor])), provideHttpClientTesting()],
    });
    return { http: TestBed.inject(HttpClient), httpMock: TestBed.inject(HttpTestingController), locale: TestBed.inject(LocaleService) };
  }

  it('appends the UI locale to a /api/v1 request with no lang param', () => {
    const { http, httpMock, locale } = setup();
    locale.set('en');

    http.get('/api/v1/home').subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/v1/home');
    expect(req.request.params.get('lang')).toBe('en');
    httpMock.verify();
  });

  it('never clobbers a caller-supplied lang param', () => {
    const { http, httpMock, locale } = setup();
    locale.set('en');

    // library-list.component.ts's own content-language filter used to be
    // sent under this exact key before it was renamed to itemLang — this
    // is the belt-and-braces guard for any future caller under the same
    // name.
    http.get('/api/v1/library/audios', { params: new HttpParams().set('lang', 'ha') }).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/v1/library/audios');
    expect(req.request.params.get('lang')).toBe('ha');
    httpMock.verify();
  });

  it('leaves non-API requests untouched', () => {
    const { http, httpMock } = setup();

    http.get('/logo-sprite.svg').subscribe();

    const req = httpMock.expectOne('/logo-sprite.svg');
    expect(req.request.params.has('lang')).toBe(false);
    httpMock.verify();
  });
});
