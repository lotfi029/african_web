import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { adminSessionExpiredInterceptor, isExemptAdminUrl } from './admin-session-expired.interceptor';
import { AdminAuthService } from './admin-auth.service';
import { AdminReauthService } from './admin-reauth.service';
import { UnsavedWorkService, registerUnsavedWork } from './unsaved-work.service';
import { Component } from '@angular/core';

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

// Review W2: with an unsaved draft open, a 401/403 must not navigate away from it.
describe('adminSessionExpiredInterceptor with unsaved work (review W2)', () => {
  function setup(dirty: boolean) {
    const calls: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([adminSessionExpiredInterceptor])),
        provideHttpClientTesting(),
        { provide: AdminAuthService, useValue: { markPasswordChangeRequired: () => calls.push('mark'), clearLocalOn401: () => calls.push('clear') } },
      ],
    });
    TestBed.inject(UnsavedWorkService).register(() => dirty);
    const router = TestBed.inject(Router);
    router.navigateByUrl = ((url: string) => {
      calls.push(`nav ${url}`);
      return Promise.resolve(true);
    }) as Router['navigateByUrl'];
    router.navigate = ((cmds: unknown[]) => {
      calls.push(`nav ${String(cmds)}`);
      return Promise.resolve(true);
    }) as Router['navigate'];
    const events: string[] = [];
    TestBed.inject(HttpClient)
      .put('/api/v1/admin/news/1', {})
      .subscribe({ next: () => events.push('next'), error: (e: { status: number }) => events.push(`error ${e.status}`), complete: () => events.push('complete') });
    const req = TestBed.inject(HttpTestingController).expectOne('/api/v1/admin/news/1');
    return { calls, events, req, reauth: TestBed.inject(AdminReauthService) };
  }

  it('401 with no draft open: clears the session and goes to the login page (unchanged)', () => {
    const { calls, events, req, reauth } = setup(false);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(calls).toEqual(['clear', 'nav /admin/login?redirect=%2F']);
    expect(events).toEqual(['error 401']);
    expect(reauth.reason()).toBeNull();
  });

  it('401 with a draft open: stays, keeps local state, opens the sign-in dialog and fails the save', () => {
    const { calls, events, req, reauth } = setup(true);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(calls).toEqual([]);
    expect(reauth.reason()).toBe('login');
    expect(events).toEqual(['error 401']);
  });

  it('403 PASSWORD_CHANGE_REQUIRED with a draft open: stays, opens the password dialog and fails the save', () => {
    const { calls, events, req, reauth } = setup(true);
    req.flush({ code: 'PASSWORD_CHANGE_REQUIRED' }, { status: 403, statusText: 'Forbidden' });
    expect(calls).toEqual(['mark']);
    expect(reauth.reason()).toBe('password');
    expect(events).toEqual(['error 403']);
  });
});

describe('registerUnsavedWork', () => {
  it('counts a component while it is mounted, and forgets it once destroyed', () => {
    @Component({ selector: 'app-dirty-probe', template: '' })
    class DirtyProbeComponent {
      dirty = true;
      constructor() {
        registerUnsavedWork(() => this.dirty);
      }
    }
    TestBed.configureTestingModule({});
    const unsaved = TestBed.inject(UnsavedWorkService);
    expect(unsaved.any()).toBe(false);
    const fixture = TestBed.createComponent(DirtyProbeComponent);
    expect(unsaved.any()).toBe(true);
    fixture.componentInstance.dirty = false;
    expect(unsaved.any()).toBe(false);
    fixture.componentInstance.dirty = true;
    fixture.destroy();
    expect(unsaved.any()).toBe(false);
  });
});
