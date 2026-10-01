import { afterEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LicensingComponent, licenceDownloadUrl } from './licensing.component';
import { SeoService } from '../../../core/seo.service';
import type { MediaAsset, PublicLicence } from '../../../core/api-types.public';

// Doc 46 F5: the licensing page's states and actions.
function asset(kind: 'image' | 'pdf', previewReady = kind === 'image'): MediaAsset {
  return { id: 'a' + kind, publicId: 'p-' + kind, kind, mimeType: kind === 'pdf' ? 'application/pdf' : 'image/png', sizeBytes: 10, widthPx: 800, heightPx: 600, alt: null, previewReady };
}
function licence(id: string, over: Partial<PublicLicence> = {}): PublicLicence {
  return { id, title: 'ترخيص الجمعية', number: '2135', issuer: 'الوزارة', issuedOn: '2025-02-16', expiresOn: '2027-02-09', isPrimary: false, asset: asset('pdf'), ...over };
}

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: SeoService, useValue: { set: () => {} } },
      { provide: ActivatedRoute, useValue: { data: of({ home: null }) } },
    ],
  });
  const fixture = TestBed.createComponent(LicensingComponent);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

function respond(licences: PublicLicence[] | 'error') {
  const { fixture, http } = setup();
  const req = http.expectOne((r) => r.url === '/api/v1/licences');
  if (licences === 'error') req.flush({ code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'x' });
  else req.flush({ data: licences });
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('LicensingComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows the primary band only when a primary licence is published', () => {
    const withPrimary = respond([licence('1', { isPrimary: true }), licence('2')]);
    expect(withPrimary.querySelector('.lic-band .lic-number')?.textContent).toContain('2135');
    expect(withPrimary.querySelectorAll('.lic-card').length).toBe(2);
    expect(withPrimary.querySelectorAll('.lic-chip').length).toBe(1);
    TestBed.resetTestingModule();
    const without = respond([licence('2')]);
    expect(without.querySelector('.lic-band')).toBeNull();
  });

  it('opens a PDF in a new tab and an image in the lightbox', () => {
    const el = respond([licence('1', { asset: asset('pdf') }), licence('2', { asset: asset('image') })]);
    const [pdfCard, imgCard] = [...el.querySelectorAll('.lic-card')];
    const view = pdfCard.querySelector<HTMLAnchorElement>('.lic-acts a.btn-ghost')!;
    expect(view.getAttribute('href')).toBe('/files/p-pdf?inline=1');
    expect(view.getAttribute('target')).toBe('_blank');
    expect(view.textContent).toContain('(تفتح في نافذة جديدة)');
    expect(imgCard.querySelector('.lic-acts button.btn-ghost')).not.toBeNull();
  });

  it('downloads through a plain link that carries the title as ?name=', () => {
    const el = respond([licence('1')]);
    expect(el.querySelector('.lic-acts a.btn-quiet')?.getAttribute('href')).toBe(`/files/p-pdf?download=1&name=${encodeURIComponent('ترخيص الجمعية')}`);
    expect(licenceDownloadUrl(licence('x', { asset: null }))).toBeNull();
  });

  it('shows the PDF preview once there is one, else the icon and tag', () => {
    const el = respond([licence('1', { asset: asset('pdf', true) }), licence('2', { asset: asset('pdf', false) })]);
    const [ready, notReady] = [...el.querySelectorAll('.lic-thumb')];
    expect(ready.querySelector('app-img img')).not.toBeNull();
    expect(notReady.querySelector('.lic-pdf-ic')).not.toBeNull();
    expect(notReady.querySelector('.lic-tag')?.textContent).toBe('PDF');
  });

  it('formats dates at noon UTC so no time zone moves them a day', () => {
    const el = respond([licence('1', { isPrimary: true, issuedOn: '2025-02-16' })]);
    expect(el.querySelector('.lic-meta')?.textContent).toContain('16');
  });

  it('has an empty state and an error state', () => {
    expect(respond([]).querySelector('.lic-state')?.textContent).toContain('لا توجد تراخيص منشورة بعد.');
    TestBed.resetTestingModule();
    expect(respond('error').querySelector('[role=alert]')?.textContent).toContain('تعذر تحميل التراخيص.');
  });
});

describe('licenceStatus (doc 50 §4)', () => {
  it('is valid through the expiry day and expired after it', async () => {
    const { licenceStatus } = await import('./licensing.component');
    expect(licenceStatus('2027-02-09', '2027-02-09')).toBe('valid');
    expect(licenceStatus('2027-02-09', '2027-02-10')).toBe('expired');
    expect(licenceStatus(null, '2027-02-10')).toBeNull();
  });
});
