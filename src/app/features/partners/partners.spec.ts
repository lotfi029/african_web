import { PartnersListComponent } from './partners-list.component';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  // Library & partners redesign (ta3lom style): two named links, never a link inside a link.
  it('has a named profile link and a separate website link', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnerCardComponent);
    fixture.componentRef.setInput('partner', P('1', { url: 'https://example.org', brief: 'نبذة', year: 2021 }));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const links = Array.from(el.querySelectorAll('.pcard-links a')) as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ar/partners/partner-1', 'https://example.org']);
    expect(links[0].getAttribute('aria-label')).toContain(P('1').name);
    expect(links[1].getAttribute('rel')).toBe('noopener noreferrer');
    expect(el.querySelector('a a')).toBeNull();
    expect(el.querySelector('.pcard-brief')?.textContent).toBe('نبذة');
    expect(el.querySelector('.pcard-year')?.textContent).toBe('2021');
  });

  it('shows the initial when a partner has no logo, and no website link without a url', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnerCardComponent);
    fixture.componentRef.setInput('partner', { ...P('2'), logoAsset: null, url: null });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.pcard-mono')?.textContent?.trim()).toBe(Array.from(P('2').name)[0]);
    expect(el.querySelectorAll('.pcard-links a').length).toBe(1);
  });
});

// Doc 52 §3.3: the landing page section.
describe('home PartnersComponent', () => {
  function render(partners: Partner[], meta?: { total: number; style: 'logos' | 'cards' | 'spotlight' }) {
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

// W7 (design C): one featured partner, rotating every 5 s, with a picker.
describe('home PartnersComponent spotlight', () => {
  const four = [P('1', { brief: 'نبذة 1' }), P('2', { brief: 'نبذة 2' }), P('3'), P('4')];

  function mount(partners: Partner[], motion: boolean) {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: !motion, media: q, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PartnersComponent);
    fixture.componentRef.setInput('partners', partners);
    fixture.componentRef.setInput('meta', { total: partners.length, style: 'spotlight' });
    fixture.detectChanges();
    TestBed.tick();
    const el = fixture.nativeElement as HTMLElement;
    const featured = () => el.querySelector('.pspot-feat h3')?.textContent?.trim();
    return { fixture, el, featured };
  }

  afterEach(() => vi.useRealTimers());

  it('features the first partner, with «شريك 1 من 4», its brief, its page link and a picker of all four', () => {
    const { el, featured } = mount(four, false);
    expect(featured()).toBe('شريك 1');
    expect(el.querySelector('.pspot-k')?.textContent).toContain('شريك 1 من 4');
    expect(el.querySelector('.pspot-feat p')?.textContent).toBe('نبذة 1');
    expect(el.querySelector('.pspot-acts a')?.getAttribute('href')).toBe('/ar/partners/partner-1');
    expect(el.querySelectorAll('.pspot-mini button')).toHaveLength(4);
    expect(el.querySelectorAll('.pspot-prog button')).toHaveLength(4);
    expect(el.querySelector('.pspot-feat')?.getAttribute('aria-roledescription')).toBe('carousel');
    expect(el.querySelector('.pspot-feat')?.getAttribute('aria-live')).toBe('off');
    expect(el.querySelector('app-partner-card, .pbelt')).toBeNull();
  });

  it('a pick shows that partner, marks it current and announces the change', () => {
    const { fixture, el, featured } = mount(four, false);
    (el.querySelectorAll('.pspot-mini button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(featured()).toBe('شريك 3');
    expect(el.querySelectorAll('.pspot-mini button')[2].getAttribute('aria-current')).toBe('true');
    expect(el.querySelectorAll('.pspot-mini button')[0].getAttribute('aria-current')).toBe('false');
    expect(el.querySelector('.pspot-feat')?.getAttribute('aria-live')).toBe('polite');
    expect(el.querySelector('.pspot-acts a')?.getAttribute('href')).toBe('/ar/partners/partner-3');
  });

  it('moves to the next partner every 5 s when motion is allowed, and pauses on hover', () => {
    vi.useFakeTimers();
    const { fixture, el, featured } = mount(four, true);
    vi.advanceTimersByTime(5000);
    fixture.detectChanges();
    expect(featured()).toBe('شريك 2');
    el.querySelector('.pspot')!.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    TestBed.tick();
    vi.advanceTimersByTime(15000);
    fixture.detectChanges();
    expect(featured()).toBe('شريك 2');
  });

  it('never rotates under reduced motion', () => {
    vi.useFakeTimers();
    const { fixture, featured } = mount(four, false);
    vi.advanceTimersByTime(20000);
    fixture.detectChanges();
    expect(featured()).toBe('شريك 1');
  });

  it('shows one partner alone: no counter, progress bar or picker', () => {
    const { el, featured } = mount([P('1')], true);
    expect(featured()).toBe('شريك 1');
    expect(el.querySelector('.pspot-k, .pspot-prog, .pspot-mini')).toBeNull();
  });

  it('caps the picker at nine', () => {
    const { el } = mount(Array.from({ length: 12 }, (_, i) => P(String(i + 1))), false);
    expect(el.querySelectorAll('.pspot-mini button')).toHaveLength(9);
    expect(el.querySelectorAll('.pspot-prog button')).toHaveLength(12);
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

  // Library & partners redesign: the ta3lom-style profile (header, body, aside).
  it('renders the header, the description and the aside with type, year and website', () => {
    const { el, seoCalls } = render({ partner: { ...DETAIL, type: 'award', year: 2023 } });
    expect(el.querySelector('h1')?.textContent).toBe('شريك 7');
    expect(el.querySelector('.prose p')?.textContent).toBe('وصف');
    const site = el.querySelector('a.pf-site') as HTMLAnchorElement;
    expect(site.getAttribute('href')).toBe('https://example.org');
    expect(site.getAttribute('target')).toBe('_blank');
    expect(site.getAttribute('rel')).toBe('noopener noreferrer');
    expect(el.querySelector('.pf-aside h2')?.textContent).toBe('جائزة أو اعتماد');
    expect(el.querySelector('.pf-aside p')?.textContent).toContain('2023');
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(seoCalls.at(-1)).toMatchObject({ path: '/partners/partner-7', robots: undefined });
  });

  it('has no visit button without a url, and is noindex in preview', () => {
    const { el, seoCalls } = render({ partner: { ...DETAIL, url: null } }, { preview: 'tok' });
    expect(el.querySelector('a.pf-site')).toBeNull();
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

// Library & partners redesign: the partners page lists partners by group, in the API's order.
describe('PartnersListComponent', () => {
  it('groups partners (implementation, supporters, awards) and ends with the "become a partner" band', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: SeoService, useValue: { set: () => {} } }],
    });
    const fixture = TestBed.createComponent(PartnersListComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url === '/api/v1/partners').flush({
      intro: null,
      data: [P('1', { type: 'implementation' }), P('2', { type: 'supporter' }), P('3', { type: 'supporter' }), P('4', { type: 'award' }), P('5')],
      total: 5,
      page: 1,
      limit: 24,
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(Array.from(el.querySelectorAll('.pp-group h2')).map((h) => h.textContent)).toEqual(['شركاء التنفيذ', 'الداعمون والجهات الوقفية', 'الجوائز والاعتمادات']);
    // A partner with no type (an older API) is listed with the supporters.
    expect(fixture.componentInstance.groups().map((g) => g.items.map((p) => p.id))).toEqual([['1'], ['2', '3', '5'], ['4']]);
    expect(el.querySelector('.pp-cta a')?.getAttribute('href')).toBe('/ar/contact');
    expect(el.querySelectorAll('h1').length).toBe(1);
    http.verify();
  });
});
