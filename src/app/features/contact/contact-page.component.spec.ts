import { afterEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ContactPageComponent, PHONE_PATTERN, channelHref } from './contact-page.component';
import { SeoService } from '../../core/seo.service';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import type { Channel, HomePayload } from '../../core/api-types.public';

// Doc 46 F5: the contact page's form, aside and map.
const CHANNELS: Channel[] = [
  { id: '2', type: 'email', label: 'البريد', value: 'info@example.org', url: null, iconAssetId: null, sortOrder: 2 },
  { id: '1', type: 'phone', label: 'الهاتف', value: '0561 680 733', url: null, iconAssetId: null, sortOrder: 1 },
  { id: '3', type: 'social', label: 'X', value: null, url: 'https://x.com/example', iconAssetId: null, sortOrder: 3 },
];

function home(location: HomePayload['settings']['location']): HomePayload {
  return { settings: { licenceNo: '1234', location }, channels: CHANNELS } as unknown as HomePayload;
}

function setup(location: HomePayload['settings']['location'] = null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([errorInterceptor])),
      provideHttpClientTesting(),
      { provide: SeoService, useValue: { set: () => {} } },
      { provide: ActivatedRoute, useValue: { data: of({ home: home(location) }) } },
    ],
  });
  const fixture = TestBed.createComponent(ContactPageComponent);
  fixture.autoDetectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
}

function type(el: HTMLElement, id: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function submit(fixture: { whenStable(): Promise<unknown> }, el: HTMLElement) {
  el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
  await fixture.whenStable();
}

describe('ContactPageComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('lists the errors on submit and marks each field invalid', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    await submit(fixture, el);
    expect(el.querySelectorAll('.ct-errs li').length).toBe(3);
    expect(el.querySelector('#ct-fullName')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#ct-fullName')?.getAttribute('aria-describedby')).toBe('ct-fullName-err');
  });

  it('sends the honeypot and the time the form was shown, with the message type', async () => {
    const { fixture, el, http } = setup();
    await fixture.whenStable();
    type(el, 'ct-fullName', 'أمينة');
    type(el, 'ct-email', 'a@example.org');
    type(el, 'ct-message', 'مرحبا');
    await fixture.whenStable();
    await submit(fixture, el);
    const req = http.expectOne('/api/v1/contact');
    expect(req.request.body).toMatchObject({ fullName: 'أمينة', email: 'a@example.org', messageType: 'enquiry', website: '' });
    expect(typeof req.request.body.formRenderedAt).toBe('number');
    req.flush({});
    await fixture.whenStable();
    const heading = el.querySelector<HTMLElement>('.ct-done h2')!;
    expect(heading.textContent).toContain('وصلتنا رسالتك');
    expect(document.activeElement).toBe(heading);
  });

  it('says so plainly on 429', async () => {
    const { fixture, el, http } = setup();
    await fixture.whenStable();
    type(el, 'ct-fullName', 'x');
    type(el, 'ct-email', 'a@example.org');
    type(el, 'ct-message', 'm');
    await fixture.whenStable();
    await submit(fixture, el);
    http.expectOne('/api/v1/contact').flush({ code: 'RATE_LIMITED' }, { status: 429, statusText: 'Too Many' });
    await fixture.whenStable();
    expect(el.querySelector('.ct-alert[role=alert]')?.textContent).toContain('أرسلت رسائل كثيرة');
  });

  it('links the licence number to the licences page with a full accessible name', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    const a = el.querySelector<HTMLAnchorElement>('a.ct-lic')!;
    expect(a.getAttribute('href')).toBe('/ar/governance/licensing');
    expect(a.getAttribute('aria-label')).toBe('رقم الترخيص 1234 — عرض التراخيص');
  });

  it('lists channels in sort order, social ones as round icon links', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    expect([...el.querySelectorAll('.ct-dl dt')].map((d) => d.textContent!.trim()).slice(0, 2)).toEqual(['الهاتف', 'البريد']);
    expect(el.querySelector('.soc.round a')?.getAttribute('aria-label')).toBe('X');
  });

  it('builds the map from the numbers, or shows the placeholder without a location', async () => {
    const withMap = setup({ lat: 24.7, lng: 46.6, zoom: 14, label: 'المقر', provider: 'osm' });
    await withMap.fixture.whenStable();
    const src = withMap.el.querySelector('.ct-map iframe')?.getAttribute('src') ?? '';
    expect(src.startsWith('https://www.openstreetmap.org/export/embed.html?bbox=')).toBe(true);
    expect(withMap.el.querySelector('.ct-dir')?.getAttribute('href')).toContain('openstreetmap.org/directions');
    TestBed.resetTestingModule();
    const none = setup(null);
    await none.fixture.whenStable();
    expect(none.el.querySelector('.ct-map iframe')).toBeNull();
    expect(none.el.querySelector('.ct-map-ph')?.textContent).toContain('موقعنا على الخريطة');
  });

});

describe('contact helpers', () => {
  it('accepts Saudi mobile formats and builds channel links', () => {
    expect(PHONE_PATTERN.test('05X XXX XXXX'.replace(/X/g, '1'))).toBe(true);
    expect(PHONE_PATTERN.test('+966 56 168 0733')).toBe(true);
    expect(PHONE_PATTERN.test('abc')).toBe(false);
    expect(channelHref(CHANNELS[1])).toBe('tel:0561680733');
    expect(channelHref({ ...CHANNELS[1], type: 'whatsapp' })).toBe('https://wa.me/966561680733');
  });
});
