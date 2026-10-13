import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminPartnersComponent, homeOrder, moveId, partnerSettingsBody, validatePartner } from './partners.component';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import type { AdminPartner } from '../../../core/api-types.admin';

function partner(id: string, over: Partial<AdminPartner> = {}): AdminPartner {
  return {
    id, slug: `p-${id}`, nameAr: `شريك ${id}`, nameEn: null, briefAr: null, briefEn: null, bodyAr: null, bodyEn: null, logoAssetId: null, url: null,
    isPublished: true, sortOrder: Number(id), showOnHome: false, showOnPage: true, homeSortOrder: 0, createdAt: '', updatedAt: '', ...over,
  };
}

// Doc 52 §3.4: the partners dashboard.
describe('partners dashboard helpers', () => {
  const msg = { badUrl: 'bad-url', badSlug: 'bad-slug', needLogo: 'need-logo' };

  it('validatePartner: http(s) only, and a logo when published on the landing page', () => {
    expect(validatePartner({ url: 'www.x.org' }, msg)).toEqual({ field: 'url', message: 'bad-url' });
    expect(validatePartner({ url: 'javascript:alert(1)' }, msg)).toEqual({ field: 'url', message: 'bad-url' });
    expect(validatePartner({ url: 'https://x.org/a' }, msg)).toBeNull();
    expect(validatePartner({ url: '' }, msg)).toBeNull();
    expect(validatePartner({ isPublished: true, showOnHome: true, logoAssetId: null }, msg)).toEqual({ field: 'logoAssetId', message: 'need-logo' });
    expect(validatePartner({ isPublished: true, showOnHome: false, logoAssetId: null }, msg)).toBeNull();
    expect(validatePartner({ isPublished: false, showOnHome: true, logoAssetId: null }, msg)).toBeNull();
  });

  it('validatePartner: an edited slug keeps the API shape; a new draft has none to check', () => {
    expect(validatePartner({ slug: 'good-slug-2' }, msg)).toBeNull();
    for (const slug of ['', 'Bad', 'a--b', '-a', 'a-', 'a b']) expect(validatePartner({ slug }, msg)).toEqual({ field: 'slug', message: 'bad-slug' });
    expect(validatePartner({ nameEn: 'x' }, msg)).toBeNull();
  });

  it('homeOrder lists only published landing-page partners, by homeSortOrder then id', () => {
    const rows = [partner('3', { showOnHome: true, homeSortOrder: 1 }), partner('1', { showOnHome: true, homeSortOrder: 1 }), partner('2', { showOnHome: true, homeSortOrder: 0 }), partner('4'), partner('5', { showOnHome: true, isPublished: false })];
    expect(homeOrder(rows).map((p) => p.id)).toEqual(['2', '1', '3']);
  });

  it('moveId swaps with the neighbour and ignores moves past either end', () => {
    expect(moveId(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('partnerSettingsBody sends exactly the section fields — never the rest of the site settings', () => {
    const body = partnerSettingsBody({ partnersHomeLimit: 40, partnersHomeStyle: 'logos', partnersPageIntroAr: '  ', partnersPageIntroEn: 'Intro' });
    expect(Object.keys(body).sort()).toEqual(['partnersHomeLimit', 'partnersHomeStyle', 'partnersPageIntroAr', 'partnersPageIntroEn']);
    expect(body).toEqual({ partnersHomeLimit: 24, partnersHomeStyle: 'logos', partnersPageIntroAr: null, partnersPageIntroEn: 'Intro' });
    const limit = (n: number) => partnerSettingsBody({ partnersHomeLimit: n, partnersHomeStyle: 'logos' })['partnersHomeLimit'];
    expect([limit(0), limit(-3), limit(NaN), limit(6.6)]).toEqual([1, 1, 8, 7]);
  });
});

describe('AdminPartnersComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(AdminPartnersComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.match((r) => r.url === '/api/v1/admin/media').forEach((r) => r.flush({ data: [], total: 0, page: 1, limit: 100 }));
    const rows = [partner('1', { showOnHome: true, homeSortOrder: 0, logoAssetId: '9' }), partner('2', { showOnHome: true, homeSortOrder: 1, logoAssetId: '9' }), partner('3')];
    http.expectOne((r) => r.url === '/api/v1/admin/partners').flush({ data: rows, total: 3, page: 1, limit: 200 });
    fixture.detectChanges();
    return { fixture, http, c: fixture.componentInstance, toast: vi.spyOn(TestBed.inject(ToastService), 'show') };
  }

  it('opens the editor on the full row, fetched by id (the list may leave out the body)', () => {
    const { c, http } = setup();
    c.onEdit(partner('3'));
    expect(c.editing()).toBeNull();
    http.expectOne('/api/v1/admin/partners/3').flush(partner('3', { bodyAr: 'نص طويل' }));
    expect(c.editing()?.['bodyAr']).toBe('نص طويل');
  });

  it('still opens the list row if the full read fails', () => {
    const { c, http } = setup();
    c.onEdit(partner('3'));
    http.expectOne('/api/v1/admin/partners/3').flush({}, { status: 500, statusText: 'Error' });
    expect(c.editing()?.['id']).toBe('3');
  });

  it('a placement toggle PATCHes that one flag', () => {
    const { http, c } = setup();
    c.setPlacement(partner('3'), { showOnPage: false });
    const req = http.expectOne('/api/v1/admin/partners/3');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ showOnPage: false });
    req.flush(partner('3', { showOnPage: false }));
    http.expectOne((r) => r.url === '/api/v1/admin/partners').flush({ data: [], total: 0, page: 1, limit: 200 });
  });

  it('turning "landing page" on without a logo shows the API\'s reason and reloads (the toggle reverts)', () => {
    const { http, c, toast } = setup();
    c.setPlacement(partner('3'), { showOnHome: true });
    http.expectOne('/api/v1/admin/partners/3').flush({ code: 'PUBLISH_BLOCKED', field: 'logoAssetId' }, { status: 409, statusText: 'Conflict' });
    http.expectOne((r) => r.url === '/api/v1/admin/partners').flush({ data: [], total: 0, page: 1, limit: 200 });
    expect(toast).toHaveBeenCalledWith('أضف شعاراً أولاً — الشعار مطلوب لعرض الشريك في الصفحة الرئيسية.', true);
  });

  it('moving a landing-page partner sends the whole new order to POST home-order', () => {
    const { http, c, fixture } = setup();
    const rows = Array.from(fixture.nativeElement.querySelectorAll('.home-order-row .nm')).map((e) => (e as HTMLElement).textContent);
    expect(rows).toEqual(['شريك 1', 'شريك 2']);
    c.moveHome(1, -1);
    const req = http.expectOne('/api/v1/admin/partners/home-order');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ids: ['2', '1'] });
    req.flush({ reordered: 2 });
    http.expectOne((r) => r.url === '/api/v1/admin/partners').flush({ data: [], total: 0, page: 1, limit: 200 });
  });

  it('saving the section settings PUTs only its four fields', () => {
    const { http, c } = setup();
    c.settings.set({ partnersHomeLimit: 6, partnersHomeStyle: 'cards', partnersPageIntroAr: 'مقدمة', partnersPageIntroEn: null });
    c.saveSettings();
    const req = http.expectOne('/api/v1/admin/settings');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ partnersHomeLimit: 6, partnersHomeStyle: 'cards', partnersPageIntroAr: 'مقدمة', partnersPageIntroEn: null });
    req.flush({});
  });

  // W7: the third home style.
  it('offers the featured-partner (spotlight) style to an admin and saves it', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AdminAuthService, useValue: { isAdmin: () => true, user: () => ({ name: 'A', role: 'admin' }) } }],
    });
    const fixture = TestBed.createComponent(AdminPartnersComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.match((r) => r.url === '/api/v1/admin/media').forEach((r) => r.flush({ data: [], total: 0, page: 1, limit: 100 }));
    http.match((r) => r.url === '/api/v1/admin/partners').forEach((r) => r.flush({ data: [], total: 0, page: 1, limit: 200 }));
    http.expectOne('/api/v1/admin/settings').flush({ partnersHomeLimit: 8, partnersHomeStyle: 'cards' });
    fixture.detectChanges();
    await fixture.whenStable();
    const radio = fixture.nativeElement.querySelector('input[name="partnersHomeStyle"][value="spotlight"]') as HTMLInputElement;
    expect(radio).not.toBeNull();
    expect(radio.closest('label')?.textContent).toContain('شريك مميز يتبدل');
    radio.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.settings()?.partnersHomeStyle).toBe('spotlight');
    fixture.componentInstance.saveSettings();
    const req = http.expectOne((r) => r.url === '/api/v1/admin/settings' && r.method === 'PUT');
    expect(req.request.body.partnersHomeStyle).toBe('spotlight');
    req.flush({});
  });

  it('shows the section settings read-only to an editor', () => {
    const { fixture } = setup();
    expect(fixture.nativeElement.textContent).toContain('يعدّلها المدير فقط.');
    expect(fixture.nativeElement.querySelector('#p_limit')).toBeNull();
  });
});
