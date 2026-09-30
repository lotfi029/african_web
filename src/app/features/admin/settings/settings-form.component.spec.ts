import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideRouter, ActivatedRoute } from '@angular/router';
import { AdminSettingsFormComponent } from './settings-form.component';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminSiteSettings } from '../../../core/api-types.admin';

// C5 (docs/39 P2 item 13): dirty tracking, revert, and server-side
// field errors on the settings singleton form.
function settings(overrides: Partial<AdminSiteSettings> = {}): AdminSiteSettings {
  return {
    heroTitleAr: 'عنوان',
    heroTitleEn: 'Title',
    taglineAr: '',
    taglineEn: '',
    ctaLabelAr: '',
    ctaLabelEn: '',
    ctaUrlAr: null,
    ctaUrlEn: null,
    videoTitleAr: '',
    videoTitleEn: '',
    introSourceUrl: null,
    introSourceType: null,
    gateTitleAr: '',
    gateTitleEn: '',
    gateLedeAr: '',
    gateLedeEn: '',
    licenceNo: null,
    authorityAr: '',
    authorityEn: '',
    foundedYear: null,
    ...overrides,
  } as AdminSiteSettings;
}

describe('AdminSettingsFormComponent', () => {
  function setup(raw: { get?: unknown; put?: unknown } = {}) {
    const api = {
      raw: vi.fn((method: string) => (method === 'get' ? (raw.get ?? of(settings())) : (raw.put ?? of(settings())))),
    } as unknown as AdminApiService;

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AdminApiService, useValue: api }, { provide: ActivatedRoute, useValue: { data: of({ section: 'hero' }) } }],
    });
    const fixture = TestBed.createComponent(AdminSettingsFormComponent);
    fixture.detectChanges();
    return { fixture, api };
  }

  it('is not dirty right after loading', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('becomes dirty once a field changes', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('heroTitleAr', 'عنوان جديد');
    expect(fixture.componentInstance.dirty()).toBe(true);
  });

  it('revert() re-fetches and clears the dirty state', () => {
    const { fixture, api } = setup();
    fixture.componentInstance.set('heroTitleAr', 'عنوان جديد');
    expect(fixture.componentInstance.dirty()).toBe(true);

    fixture.componentInstance.revert();

    expect(api.raw).toHaveBeenCalledWith('get', '/settings');
    expect(fixture.componentInstance.dirty()).toBe(false);
    expect(fixture.componentInstance.draft()['heroTitleAr']).toBe('عنوان'); // back to the loaded value
  });

  it('a successful save clears the dirty state', () => {
    const { fixture } = setup({ put: of(settings({ heroTitleAr: 'محفوظ' })) });
    fixture.componentInstance.set('heroTitleAr', 'عنوان جديد');

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('a 400 with issues populates fieldErrors from the response path', () => {
    const error = { error: { issues: [{ path: ['heroTitleAr'], message: 'Too long' }] }, uiMessage: 'خطأ' };
    const { fixture } = setup({ put: throwError(() => error) });

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.fieldErrors().has('heroTitleAr')).toBe(true);
  });

  // docs/42 §4: the CTA link fields go out with the hero section, and a
  // non-https value comes back as a 400 flagged on that field.
  it('sends ctaUrlAr/ctaUrlEn with the hero section, empty as null', () => {
    const { fixture, api } = setup();
    fixture.componentInstance.set('ctaUrlAr', 'https://african.byenah.com/ar');
    fixture.componentInstance.set('ctaUrlEn', '');

    fixture.componentInstance.submit();

    const body = (api.raw as unknown as { mock: { calls: unknown[][] } }).mock.calls.find((c) => c[0] === 'put')?.[2] as Record<string, unknown>;
    expect(body['ctaUrlAr']).toBe('https://african.byenah.com/ar');
    expect(body['ctaUrlEn']).toBeNull();
  });

  it('shows a 400 on ctaUrlEn as a field error', () => {
    const error = { error: { issues: [{ path: ['ctaUrlEn'], message: 'Invalid string: must start with "https://"' }] }, uiMessage: 'خطأ' };
    const { fixture } = setup({ put: throwError(() => error) });
    fixture.componentInstance.set('ctaUrlEn', 'http://example.org');

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.fieldErrors().has('ctaUrlEn')).toBe(true);
    const field = (fixture.nativeElement as HTMLElement).querySelector('#s_ctaUrlEn')?.closest('.field');
    expect(field?.querySelector('.field-error')).not.toBeNull();
  });

  it('revert() also clears any field errors from a previous failed submit', () => {
    const error = { error: { issues: [{ path: ['heroTitleAr'] }] }, uiMessage: 'خطأ' };
    const { fixture } = setup({ put: throwError(() => error) });
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.fieldErrors().size).toBeGreaterThan(0);

    fixture.componentInstance.revert();

    expect(fixture.componentInstance.fieldErrors().size).toBe(0);
  });
});
