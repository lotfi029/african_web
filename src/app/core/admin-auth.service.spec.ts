import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AdminAuthService } from './admin-auth.service';
import { AdminApiService } from './admin-api.service';

// docs/42 §2: the sidebar's Logout sends the user to /admin/login whatever
// the API answers, so the local session has to be gone on both paths —
// otherwise the guard would bounce a failed logout straight back in.
describe('AdminAuthService.logout', () => {
  function setup(logoutResult: 'ok' | 'error') {
    const raw = vi.fn((method: string, path: string) => {
      if (path === '/auth/login') return of({ user: { id: '1', name: 'Admin', role: 'admin' }, csrfToken: 'tok' });
      return logoutResult === 'ok' ? of(null) : throwError(() => new Error('offline'));
    });
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: { raw } }] });
    const auth = TestBed.inject(AdminAuthService);
    auth.login('a@b.c', 'x').subscribe();
    expect(auth.user()).not.toBeNull();
    return auth;
  }

  it('clears the user and CSRF token when the API call succeeds', () => {
    const auth = setup('ok');
    auth.logout().subscribe();
    expect(auth.user()).toBeNull();
    expect(auth.csrfToken()).toBeNull();
  });

  it('clears the user and CSRF token when the API call fails', () => {
    const auth = setup('error');
    auth.logout().subscribe({ error: () => {} });
    expect(auth.user()).toBeNull();
    expect(auth.csrfToken()).toBeNull();
  });
});
