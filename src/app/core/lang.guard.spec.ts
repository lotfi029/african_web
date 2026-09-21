import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { langGuard } from './lang.guard';
import { LocaleService } from './locale.service';

// Plan D12: langGuard has no visual signature — its whole job (plan A1) is
// to make LocaleService.set() run before any resolver's HTTP call does, so
// a screenshot can never confirm it's still wired correctly. A minimal
// ActivatedRouteSnapshot stub is enough; the guard only reads
// route.paramMap and state.url.
function routeWithLang(lang: string | null): ActivatedRouteSnapshot {
  return { paramMap: { get: (key: string) => (key === 'lang' ? lang : null) } } as unknown as ActivatedRouteSnapshot;
}

function stateWithUrl(url: string): RouterStateSnapshot {
  return { url } as RouterStateSnapshot;
}

describe('langGuard', () => {
  it('sets the locale and allows activation for a supported :lang', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const locale = TestBed.inject(LocaleService);
    expect(locale.locale()).toBe('ar'); // the service's own default

    const result = TestBed.runInInjectionContext(() => langGuard(routeWithLang('en'), stateWithUrl('/en')));

    expect(result).toBe(true);
    expect(locale.locale()).toBe('en');
  });

  it('redirects an unsupported :lang to /ar while preserving the rest of the path', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => langGuard(routeWithLang('fr'), stateWithUrl('/fr/library/audios')));

    // A UrlTree, not `true` — the router-facing contract for "redirect
    // instead of activating".
    expect(result).not.toBe(true);
    expect(router.serializeUrl(result as never)).toBe('/ar/library/audios');
  });

  it('redirects a missing :lang to bare /ar', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => langGuard(routeWithLang(null), stateWithUrl('/')));

    expect(router.serializeUrl(result as never)).toBe('/ar');
  });
});
