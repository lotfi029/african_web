import { describe, expect, it, vi } from 'vitest';
import { DeferBlockState, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FooterComponent, dedupeChannels, isDonatePath } from './footer.component';
import { LocaleService } from '../../core/locale.service';
import type { Channel, HomePayload, Language } from '../../core/api-types.public';

// Doc 50 §5.3: the footer draws each channel from its own `icon` and
// `href` (the API's) — socialIconFor's URL/label guessing is gone.
describe('FooterComponent channels', () => {
  const channels: Channel[] = [
    { id: '1', type: 'phone', label: 'الهاتف', value: '0561680733', url: null, iconAssetId: null, sortOrder: 1, icon: 'phone', href: 'tel:+966561680733' },
    { id: '2', type: 'whatsapp', label: 'واتساب', value: '+966561680733', url: null, iconAssetId: null, sortOrder: 2, icon: 'whatsapp', href: 'https://wa.me/966561680733' },
    { id: '3', type: 'address', label: 'العنوان', value: 'الرياض', url: null, iconAssetId: null, sortOrder: 3, icon: 'address', href: null },
    { id: '4', type: 'social', label: 'إنستغرام', value: '@homeafrican', url: 'https://instagram.com/homeafrican', iconAssetId: null, sortOrder: 4, icon: 'instagram', href: 'https://instagram.com/homeafrican' },
    { id: '5', type: 'social', label: 'حساب بلا رابط', value: null, url: null, iconAssetId: null, sortOrder: 5, icon: 'x', href: null },
  ];

  // The channels sit in a `@defer (hydrate on idle)` block: render it as it
  // would be once loaded.
  async function render(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { data: of({ home: { channels, settings: {} } as unknown as HomePayload }) } }],
    });
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    return fixture.nativeElement;
  }

  it('links phone and WhatsApp by the API href, icon + ltr text; external links open safely', async () => {
    const el = await render();
    const [tel, wa] = Array.from(el.querySelectorAll('a.foot-ch')) as HTMLAnchorElement[];
    expect(tel.getAttribute('href')).toBe('tel:+966561680733');
    expect(tel.getAttribute('dir')).toBe('ltr');
    expect(tel.getAttribute('target')).toBeNull();
    expect(tel.querySelector('app-channel-icon svg')).not.toBeNull();
    expect(wa.getAttribute('target')).toBe('_blank');
    expect(wa.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('shows an address as text, not a link', async () => {
    const el = await render();
    expect(el.querySelector('span.foot-ch')?.textContent).toContain('الرياض');
    expect(el.querySelector('span.foot-ch')?.getAttribute('dir')).toBeNull();
  });

  it('puts the contact lines in the contact column and the social icons in the about column', async () => {
    const el = await render();
    const cols = Array.from(el.querySelectorAll('.foot-grid > .foot-col'));
    expect(cols[0].querySelector('.soc')).not.toBeNull();
    expect(cols[0].querySelector('.foot-ch')).toBeNull();
    expect(cols[3].querySelectorAll('.foot-ch').length).toBe(3);
    expect(cols[3].querySelector('.soc')).toBeNull();
  });

  it('renders social channels as icon-only links named by their label, skipping ones without href', async () => {
    const links = Array.from((await render()).querySelectorAll('.soc a'));
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('aria-label')).toBe('إنستغرام');
    expect(links[0].getAttribute('href')).toBe('https://instagram.com/homeafrican');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
    expect(links[0].textContent?.trim()).toBe('');
  });
});

describe('dedupeChannels', () => {
  const ch = (id: string, type: Channel['type'], value: string): Channel =>
    ({ id, type, label: type, value, url: null, iconAssetId: null, sortOrder: Number(id) });

  it('keeps one of each type + value, ignoring spaces', () => {
    const out = dedupeChannels([ch('1', 'phone', '0561680733'), ch('2', 'phone', '056 168 0733'), ch('3', 'whatsapp', '0561680733')]);
    expect(out.map((c) => c.id)).toEqual(['1', '3']);
  });
});

// W5: footer A — donate band, four columns, languages row, bottom bar.
describe('FooterComponent layout (W5)', () => {
  const lang = (id: string, code: string, name: string, audios: number): Language =>
    ({ id, code, name, nativeName: name, direction: 'ltr', url: null, sortOrder: Number(id), libraryCounts: { audio: audios, video: 0, podcast: 0, image: 0 } }) as unknown as Language;
  const channels = Array.from({ length: 6 }, (_, i) =>
    ({ id: `${i}`, type: 'phone', label: 'الهاتف', value: `05${i}`, url: null, iconAssetId: null, sortOrder: i, icon: 'phone', href: `tel:05${i}` })) as Channel[];

  async function render(opts: { url?: string; languages?: Language[]; locale?: 'ar' | 'en' } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { data: of({ home: { channels, settings: { licenceNo: '1000823100' }, languages: opts.languages ?? [lang('1', 'ha', 'Hausa', 3), lang('2', 'sw', 'Kiswahili', 0)] } as unknown as HomePayload }) },
        },
      ],
    });
    if (opts.url) vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(opts.url);
    if (opts.locale) TestBed.inject(LocaleService).set(opts.locale);
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    return { el: fixture.nativeElement as HTMLElement, fixture };
  }
  const hrefs = (root: Element) => Array.from(root.querySelectorAll('a')).map((a) => a.getAttribute('href'));

  it('opens with a donate / choose-language band', async () => {
    const { el } = await render();
    expect(hrefs(el.querySelector('.foot-cta')!)).toEqual(['/ar/donate', '/ar/gate']);
    expect(el.querySelector('.foot-cta h3')?.textContent).toContain('ساهم في نشر العلم');
  });

  it('has no band on the donate page itself', async () => {
    const { el } = await render({ url: '/ar/donate' });
    expect(el.querySelector('.foot-cta')).toBeNull();
    expect(isDonatePath('/en/donate?x=1')).toBe(true);
    expect(isDonatePath('/ar/donate-info')).toBe(false);
    expect(isDonatePath('/ar')).toBe(false);
  });

  it('lists the main pages only: five quick links', async () => {
    const { el } = await render();
    const col = el.querySelectorAll('.foot-grid > .foot-col')[1];
    expect(col.querySelector('h4')?.textContent).toContain('روابط سريعة');
    expect(hrefs(col)).toEqual(['/ar#about', '/ar/library/videos', '/ar/news', '/ar/partners', '/ar/beneficiaries']);
  });

  it('keeps governance to its four most visited pages', async () => {
    const { el } = await render();
    const col = el.querySelectorAll('.foot-grid > .foot-col')[2];
    expect(hrefs(col)).toEqual([
      '/ar/governance/board-members', '/ar/governance/general-assembly', '/ar/governance/financial-reports', '/ar/governance/licensing',
    ]);
  });

  it('shows at most four contact lines', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('.foot-grid > .foot-col')[3].querySelectorAll('.foot-ch').length).toBe(4);
  });

  it('lists the languages taught, linking those with items like the home strip', async () => {
    const { el } = await render();
    const row = el.querySelector('.foot-bottom .foot-langs')!;
    expect(row.querySelector('.foot-langs-t')?.textContent).toContain('نعلّم باللغات');
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/ar/library/audios?itemLang=ha');
    expect(row.querySelector('.foot-lang-soon')?.textContent).toContain('Kiswahili');
  });

  it('has no languages row without languages', async () => {
    const { el } = await render({ languages: [] });
    expect(el.querySelector('.foot-langs')).toBeNull();
  });

  it('keeps the licence link, and «أعلى الصفحة» scrolls up and focuses #main', async () => {
    const { el } = await render();
    expect(el.querySelector('.foot-bottom a')?.getAttribute('href')).toBe('/ar/governance/licensing');
    const main = document.createElement('main');
    main.id = 'main';
    main.tabIndex = -1;
    document.body.appendChild(main);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    (el.querySelector('button.foot-top') as HTMLButtonElement).click();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(document.activeElement).toBe(main);
    scrollTo.mockRestore();
    main.remove();
  });

  it('renders English headings in the en locale', async () => {
    const { el } = await render({ locale: 'en' });
    const heads = Array.from(el.querySelectorAll('.foot-grid h4')).map((h) => h.textContent?.trim());
    expect(heads).toEqual(['Quick links', 'Governance', 'Contact us']);
    expect(el.querySelector('.foot-cta a')?.getAttribute('href')).toBe('/en/donate');
  });
});

// P1: on a phone the link sections are an accordion; elsewhere always open.
describe('FooterComponent sections (P1)', () => {
  // The test DOM has no matchMedia: stand one in, and put the original back.
  function stubMatchMedia(matches: boolean) {
    const original = window.matchMedia;
    const mq = { matches, media: '', addEventListener: vi.fn(), removeEventListener: vi.fn() };
    window.matchMedia = vi.fn().mockReturnValue(mq) as unknown as typeof window.matchMedia;
    return { mockRestore: () => { window.matchMedia = original; } };
  }

  async function render(phone: boolean | null) {
    const spy = phone === null ? null : stubMatchMedia(phone);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { data: of({ home: { channels: [], settings: {}, languages: [] } as unknown as HomePayload }) } }],
    });
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    if (phone !== null) await fixture.whenStable();
    fixture.detectChanges();
    spy?.mockRestore();
    const el = fixture.nativeElement as HTMLElement;
    return { el, sections: Array.from(el.querySelectorAll('details.foot-sec')) as HTMLDetailsElement[] };
  }

  it('renders every section open before the browser knows the width (server, no JS)', async () => {
    const { sections } = await render(null);
    expect(sections.length).toBe(3);
    expect(sections.every((d) => d.hasAttribute('open'))).toBe(true);
  });

  it('starts closed on a phone, and a section opens on its heading', async () => {
    const { sections } = await render(true);
    expect(sections.some((d) => d.hasAttribute('open'))).toBe(false);
    expect(sections[0].querySelector('summary')?.getAttribute('tabindex')).toBeNull();
    const click = new MouseEvent('click', { cancelable: true });
    sections[0].querySelector('summary')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it('keeps every section open on wider screens: the heading does nothing and is not a tab stop', async () => {
    const { sections } = await render(false);
    expect(sections.every((d) => d.hasAttribute('open'))).toBe(true);
    const summary = sections[1].querySelector('summary')!;
    expect(summary.getAttribute('tabindex')).toBe('-1');
    const click = new MouseEvent('click', { cancelable: true });
    summary.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    sections[1].open = false;
    sections[1].dispatchEvent(new Event('toggle'));
    expect(sections[1].open).toBe(true);
  });
});
