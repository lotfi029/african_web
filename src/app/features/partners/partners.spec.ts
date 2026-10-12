import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RESPONSE_INIT } from '@angular/core';
import { of } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SeoService, type SeoInput } from '../../core/seo.service';
import { PartnerCardComponent } from './partner-card.component';
import { PartnerDetailComponent } from './partner-detail.component';
import { PartnersComponent } from '../home/sections/partners.component';
import type { Partner, PartnerDetail } from '../../core/api-types.public';
import type { PartnerResult } from './partner.resolver';

const P = (id: string, over: Partial<Partner> = {}): Partner => ({ id, slug: `partner-${id}`, name: `شريك ${id}`, brief: null, logoAsset: null, url: null, hasBody: false, ...over });

// jsdom has no matchMedia; the reveal-on-scroll directive asks for reduced motion.
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
});

// Doc 52 §3.2: the card links to the partner's own page, never its external site.
describe('PartnerCardComponent', () => {
  it('links the whole card internally', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnerCardComponent);
    fixture.componentRef.setInput('partner', P('1', { url: 'https://example.org', brief: 'نبذة' }));
    fixture.detectChanges();
    const a = fixture.nativeElement.querySelector('a.pcard') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('/ar/partners/partner-1');
    expect(fixture.nativeElement.querySelector('a[href^="https://"]')).toBeNull();
    expect(a.querySelector('.pcard-brief')?.textContent).toBe('نبذة');
  });
});

// Doc 52 §3.3: the landing page section.
describe('home PartnersComponent', () => {
  function render(partners: Partner[], meta?: { total: number; style: 'logos' | 'cards' }) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnersComponent);
    fixture.componentRef.setInput('partners', partners);
    fixture.componentRef.setInput('meta', meta);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws cards by default and logos when the style says so, each linking internally with the name as its accessible name', () => {
    expect(render([P('1'), P('2')]).querySelectorAll('app-partner-card')).toHaveLength(2);
    TestBed.resetTestingModule();
    const el = render([P('1'), P('2')], { total: 2, style: 'logos' });
    const links = Array.from(el.querySelectorAll('a.plogo'));
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('/ar/partners/partner-1');
    expect(links[0].getAttribute('aria-label')).toBe('شريك 1');
    expect(el.querySelector('app-partner-card')).toBeNull();
  });

  it('turns the logos into a moving belt when motion is allowed, with the copies hidden from screen readers and keyboards', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    // With motion allowed the section's reveal-on-scroll directive needs one; jsdom has none.
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnersComponent);
    fixture.componentRef.setInput('partners', [P('1'), P('2')]);
    fixture.componentRef.setInput('meta', { total: 2, style: 'logos' });
    fixture.detectChanges();
    TestBed.tick();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.pbelt')?.classList).toContain('is-live');
    const items = Array.from(el.querySelectorAll('.pbelt-track > li'));
    expect(items).toHaveLength(20); // two halves of ≥10 tiles
    const real = items.filter((li) => !li.hasAttribute('aria-hidden'));
    expect(real).toHaveLength(2);
    for (const li of items.slice(2)) {
      expect(li.getAttribute('aria-hidden')).toBe('true');
      expect(li.querySelector('a')?.getAttribute('tabindex')).toBe('-1');
    }
  });

  it('shows "view all" whenever the partners page lists anyone', () => {
    expect(render([P('1')], { total: 0, style: 'cards' }).textContent).not.toContain('عرض كل الشركاء');
    TestBed.resetTestingModule();
    const el = render([P('1')], { total: 1, style: 'cards' });
    const all = Array.from(el.querySelectorAll('a')).find((a) => a.textContent!.includes('عرض كل الشركاء'));
    expect(all?.getAttribute('href')).toBe('/ar/partners');
  });
});

// Doc 52 §3.2: the partner page.
describe('PartnerDetailComponent', () => {
  const DETAIL: PartnerDetail = { ...P('7', { brief: 'نبذة', url: 'https://example.org' }), hasBody: true, body: '<p>وصف</p>', prev: { slug: 'partner-6', name: 'السابق' }, next: null };

  function render(result: PartnerResult, query: Record<string, string> = {}) {
    const seoCalls: SeoInput[] = [];
    const responseInit: { status?: number } = {};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SeoService, useValue: { set: (i: SeoInput) => seoCalls.push(i) } },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: ActivatedRoute, useValue: { data: of({ result }), queryParamMap: of(convertToParamMap(query)) } },
      ],
    });
    const fixture = TestBed.createComponent(PartnerDetailComponent);
    fixture.detectChanges();
    TestBed.tick();
    return { el: fixture.nativeElement as HTMLElement, seoCalls, responseInit };
  }

  it('renders the description, the external link (new window, noopener) and the neighbours', () => {
    const { el, seoCalls } = render({ partner: DETAIL });
    expect(el.querySelector('h1')?.textContent).toBe('شريك 7');
    expect(el.querySelector('.prose p')?.textContent).toBe('وصف');
    const visit = el.querySelector('a.partner-visit') as HTMLAnchorElement;
    expect(visit.getAttribute('href')).toBe('https://example.org');
    expect(visit.getAttribute('target')).toBe('_blank');
    expect(visit.getAttribute('rel')).toBe('noopener noreferrer');
    expect(el.querySelector('.bn-nav-prev')?.getAttribute('href')).toBe('/ar/partners/partner-6');
    expect(el.querySelector('.bn-nav-next')).toBeNull();
    expect(seoCalls.at(-1)).toMatchObject({ path: '/partners/partner-7', robots: undefined });
  });

  it('has no visit button without a url, and is noindex in preview', () => {
    const { el, seoCalls } = render({ partner: { ...DETAIL, url: null } }, { preview: 'tok' });
    expect(el.querySelector('a.partner-visit')).toBeNull();
    expect(el.querySelector('.preview-note')).not.toBeNull();
    expect(seoCalls.at(-1)?.robots).toBe('noindex');
  });

  it('an unknown partner is a real 404; any other failure keeps a 200', () => {
    const nf = render({ notFound: true });
    expect(nf.el.querySelector('app-not-found')).not.toBeNull();
    expect(nf.responseInit.status).toBe(404);
    TestBed.resetTestingModule();
    const err = render({ error: true });
    expect(err.el.querySelector('app-empty-state')).not.toBeNull();
    expect(err.responseInit.status).toBe(200);
  });
});
