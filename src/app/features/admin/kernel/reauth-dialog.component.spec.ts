import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { type Observable, of, throwError } from 'rxjs';
import { ReauthDialogComponent } from './reauth-dialog.component';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { AdminReauthService } from '../../../core/admin-reauth.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';

// Review W2: the in-place sign-in that keeps an editor's draft alive.
function render(auth: { login?: () => Observable<unknown>; refreshMe?: () => Observable<unknown> }) {
  const toasts: string[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: AdminAuthService, useValue: { user: () => ({ email: 'ed@example.org' }), ...auth } },
      { provide: ToastService, useValue: { show: (m: string) => toasts.push(m) } },
    ],
  });
  const reauth = TestBed.inject(AdminReauthService);
  const fixture = TestBed.createComponent(ReauthDialogComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const refresh = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  return { reauth, fixture, el, toasts, refresh, cmp: fixture.componentInstance };
}

describe('ReauthDialogComponent (review W2)', () => {
  it('is closed until the interceptor asks, then shows the sign-in form with the email filled in', () => {
    const { reauth, el, refresh, cmp } = render({});
    expect(el.querySelector('.modal.open')).toBeNull();
    reauth.open('login');
    refresh();
    expect(el.querySelector('.modal.open')).not.toBeNull();
    expect(el.querySelector('#reauth-p')).not.toBeNull();
    expect(cmp.email).toBe('ed@example.org');
  });

  it('signing in closes the dialog and says to save again', () => {
    const { reauth, refresh, cmp, toasts } = render({ login: () => of({ user: { mustChangePassword: false }, csrfToken: 't' }) });
    reauth.open('login');
    refresh();
    cmp.password = 'pw';
    cmp.submit({ invalid: false } as never);
    expect(reauth.reason()).toBeNull();
    expect(toasts).toHaveLength(1);
  });

  it('a wrong password keeps the dialog open with an error', () => {
    const { reauth, refresh, cmp, el } = render({ login: () => throwError(() => new HttpErrorResponse({ status: 401 })) });
    reauth.open('login');
    refresh();
    cmp.submit({ invalid: false } as never);
    refresh();
    expect(reauth.reason()).toBe('login');
    expect(el.querySelector('.field-error')).not.toBeNull();
  });

  it('a new session that owes a password change moves on to the password step', () => {
    const { reauth, refresh, cmp } = render({ login: () => of({ user: { mustChangePassword: true }, csrfToken: 't' }) });
    reauth.open('login');
    refresh();
    cmp.submit({ invalid: false } as never);
    expect(reauth.reason()).toBe('password');
  });

  it('password step: links the change form in a new tab; "Done" closes once the API agrees', () => {
    let owes = true;
    const { reauth, refresh, cmp, el } = render({ refreshMe: () => of({ mustChangePassword: owes }) });
    reauth.open('password');
    refresh();
    const link = el.querySelector<HTMLAnchorElement>('a[href="/admin/account/password"]');
    expect(link?.target).toBe('_blank');
    cmp.passwordChanged();
    refresh();
    expect(reauth.reason()).toBe('password');
    expect(el.querySelector('.field-error')).not.toBeNull();
    owes = false;
    cmp.passwordChanged();
    expect(reauth.reason()).toBeNull();
  });
});
