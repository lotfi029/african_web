import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { adminSessionExpiredInterceptor, isExemptAdminUrl } from './admin-session-expired.interceptor';
import { AdminAuthService } from './admin-auth.service';

describe('isExemptAdminUrl', () => {
  it('exempts /me exactly, not /members', () => {
    expect(isExemptAdminUrl('/api/v1/admin/me')).toBe(true);
    expect(isExemptAdminUrl('/api/v1/admin/members?bodyId=1')).toBe(false);
    expect(isExemptAdminUrl('/api/v1/admin/auth/accept/abc')).toBe(true);
  });
});

describe('adminSessionExpiredInterceptor: 403 PASSWORD_CHANGE_REQUIRED (doc 50 §6.4)', () => {
  it('redirects to the change form and swallows the error (no toast)', () => {
    let marked = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([adminSessionExpiredInterceptor])),
        provideHttpClientTesting(),
        { provide: AdminAuthService, useValue: { markPasswordChangeRequired: () => (marked = true), clearLocalOn401: () => {} } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigated: unknown[] = [];
    router.navigate = ((cmds: unknown[], extras: unknown) => {
      navigated.push([cmds, extras]);
      return Promise.resolve(true);
    }) as Router['navigate'];
    const events: string[] = [];
    TestBed.inject(HttpClient)
      .get('/api/v1/admin/news')
      .subscribe({ next: () => events.push('next'), error: () => events.push('error'), complete: () => events.push('complete') });
    TestBed.inject(HttpTestingController).expectOne('/api/v1/admin/news').flush({ code: 'PASSWORD_CHANGE_REQUIRED' }, { status: 403, statusText: 'Forbidden' });
    expect(marked).toBe(true);
    expect(navigated[0]).toEqual([['/admin/account/password'], { queryParams: { redirect: '/' } }]);
    expect(events).toEqual(['complete']);
  });
});
