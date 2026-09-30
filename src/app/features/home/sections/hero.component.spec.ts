import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeroComponent } from './hero.component';
import type { SiteSettings } from '../../../core/api-types.public';

// docs/42 §4: the hero CTA goes to the admin-set URL (same tab) when there
// is one, and to the library through the router otherwise.
function settings(overrides: Partial<SiteSettings> = {}): SiteSettings {
  return {
    id: '1', licenceNo: null, authority: null, foundedYear: null, heroTitle: 'T', tagline: 'L',
    ctaLabel: 'ابدأ رحلتك التعليمية', ctaUrl: null, videoTitle: null, introSourceUrl: null, introSourceType: null,
    introEmbedUrl: null, gateTitle: null, gateLede: null, location: null, donateNote: null, ...overrides,
  };
}

function render(s: SiteSettings): HTMLAnchorElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(HeroComponent);
  fixture.componentRef.setInput('settings', s);
  fixture.componentRef.setInput('languageCount', 0);
  fixture.componentRef.setInput('libraryTotal', 0);
  fixture.componentRef.setInput('governance', { documents: { total: 0 } });
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('.cta a.btn-primary');
}

describe('HeroComponent CTA', () => {
  it('links to ctaUrl in the same tab when it is set', () => {
    const a = render(settings({ ctaUrl: 'https://african.byenah.com/ar' }));
    expect(a.getAttribute('href')).toBe('https://african.byenah.com/ar');
    expect(a.getAttribute('target')).toBeNull();
    expect(a.textContent).toContain('ابدأ رحلتك التعليمية');
  });

  it('falls back to the library route when ctaUrl is null', () => {
    const a = render(settings({ ctaUrl: null }));
    expect(a.getAttribute('href')).toBe('/ar/library/audios');
  });
});
