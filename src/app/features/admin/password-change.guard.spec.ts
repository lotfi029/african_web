import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { passwordChangeRedirect } from './admin-auth.guard';
import { safeAdminRedirect } from './account/change-password.component';
import type { AdminAuthService } from '../../core/admin-auth.service';

describe('forced password change (doc 50 §6.4)', () => {
  const auth = (must: boolean) => ({ mustChangePassword: () => must }) as unknown as AdminAuthService;
  const router = () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    return TestBed.inject(Router);
  };

  it('sends every admin page to the change form, carrying where it was going', () => {
    const r = router();
    expect(r.serializeUrl(passwordChangeRedirect(auth(true), r, '/admin/news')!)).toBe('/admin/account/password?redirect=%2Fadmin%2Fnews');
  });
  it('lets the form itself, and everyone without the flag, through', () => {
    const r = router();
    expect(passwordChangeRedirect(auth(true), r, '/admin/account/password?redirect=/admin')).toBeNull();
    expect(passwordChangeRedirect(auth(false), r, '/admin/news')).toBeNull();
  });
  it('only continues to admin paths afterwards', () => {
    expect(safeAdminRedirect('/admin/news')).toBe('/admin/news');
    expect(safeAdminRedirect('/admin')).toBe('/admin');
    expect(safeAdminRedirect('https://evil.example/admin')).toBeNull();
    expect(safeAdminRedirect('//evil.example')).toBeNull();
    expect(safeAdminRedirect('/admin/account/password')).toBeNull();
    expect(safeAdminRedirect(null)).toBeNull();
  });
});
