import { afterEach, describe, expect, it } from 'vitest';
import { DOCUMENT, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeroComponent } from './hero.component';
import type { MediaAsset, SiteSettings } from '../../../core/api-types.public';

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

// Perf pass 1.2: the video cover is the LCP image when the hero shows it.
describe('HeroComponent cover image', () => {
  const cover: MediaAsset = {
    id: '9', publicId: 'abc', kind: 'image', mimeType: 'image/webp', sizeBytes: 1, widthPx: 1600, heightPx: 900, alt: null, previewReady: true,
  };
  const withVideo = () => settings({ introEmbedUrl: 'https://www.youtube-nocookie.com/embed/x', introCoverAsset: cover });

  function mount(s: SiteSettings, platform: 'server' | 'browser') {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: platform }] });
    const fixture = TestBed.createComponent(HeroComponent);
    fixture.componentRef.setInput('settings', s);
    fixture.componentRef.setInput('languageCount', 0);
    fixture.componentRef.setInput('libraryTotal', 0);
    fixture.componentRef.setInput('governance', { documents: { total: 0 } });
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, head: TestBed.inject(DOCUMENT).head };
  }
  const preloads = (head: HTMLHeadElement) => head.querySelectorAll('link[rel="preload"][as="image"]');

  afterEach(() => preloads(TestBed.inject(DOCUMENT).head).forEach((l) => l.remove()));

  it('renders the cover eagerly, high priority, with its intrinsic size', () => {
    const { el } = mount(withVideo(), 'browser');
    const img = el.querySelector('.vid img')!;
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
    expect(img.getAttribute('width')).toBe('1600');
    expect(img.getAttribute('height')).toBe('900');
  });

  it('preloads exactly the srcset and sizes the <img> uses, on the server', () => {
    const { el, head } = mount(withVideo(), 'server');
    const img = el.querySelector('.vid img')!;
    const [link] = Array.from(preloads(head));
    expect(link).toBeDefined();
    expect(link.getAttribute('imagesrcset')).toBe(img.getAttribute('srcset'));
    expect(link.getAttribute('imagesizes')).toBe(img.getAttribute('sizes'));
    expect(link.getAttribute('fetchpriority')).toBe('high');
  });

  it('adds no preload in the browser, or when the hero has no video cover', () => {
    expect(preloads(mount(withVideo(), 'browser').head).length).toBe(0);
    TestBed.resetTestingModule();
    expect(preloads(mount(settings(), 'server').head).length).toBe(0);
  });
});

// W4: background art G sits behind the hero's content.
describe('HeroComponent background art', () => {
  it('puts app-hero-art first in .hero, under the content, with at most nine language names', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }] });
    const fixture = TestBed.createComponent(HeroComponent);
    fixture.componentRef.setInput('settings', settings());
    fixture.componentRef.setInput('languageCount', 0);
    fixture.componentRef.setInput('libraryTotal', 0);
    fixture.componentRef.setInput('governance', { documents: { total: 0 } });
    const languages = Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, name: `L${i}` }));
    fixture.componentRef.setInput('languages', languages);
    fixture.detectChanges();
    const hero = (fixture.nativeElement as HTMLElement).querySelector('section.hero')!;
    expect(hero.firstElementChild?.tagName.toLowerCase()).toBe('app-hero-art');
    expect(hero.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(fixture.componentInstance.artNames()).toEqual(['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8']);
  });
});
