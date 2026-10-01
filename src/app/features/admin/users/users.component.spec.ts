import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminUsersComponent } from './users.component';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { userFormErrors } from './user-errors';
import type { AdminUser } from '../../../core/api-types.admin';
import type { ApiError } from '../../../core/interceptors/error.interceptor';

const user = (id: string, o: Partial<AdminUser> = {}): AdminUser =>
  ({ id, name: `User ${id}`, email: `u${id}@example.org`, role: 'editor', isLocked: false, failedLogins: 0, lastLoginAt: null, createdAt: '', updatedAt: '', ...o }) as AdminUser;

function render(me = user('1', { role: 'admin' })) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting(), { provide: AdminAuthService, useValue: { user: () => me, isAdmin: () => true } }],
  });
  const fixture = TestBed.createComponent(AdminUsersComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/v1/admin/users').flush([me, user('2', { invitePending: true }), user('3', { isLocked: true })]);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, http, c: fixture.componentInstance };
}

describe('AdminUsersComponent (doc 50 §6)', () => {
  it('switches the create form by mode', async () => {
    const { fixture, el, c } = render();
    c.openCreate();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelector('#nPass')).not.toBeNull();
    expect(Array.from(document.querySelectorAll('.modal label.chk')).map((l) => l.textContent!.trim())).toContain('إلزام المستخدم بتغيير كلمة المرور عند أول دخول');
    c.newMode = 'invite';
    fixture.detectChanges();
    expect(document.querySelector('#nPass')).toBeNull();
    expect(el).toBeTruthy();
  });

  it('posts mode=password with the options, and maps 409 EMAIL_TAKEN under the email', () => {
    const { fixture, http, c } = render();
    c.openCreate();
    c.newName = 'Sara';
    c.newEmail = 'taken@example.org';
    c.newPassword.set('Vt7#kq2Lm9!zP');
    c.create();
    const req = http.expectOne('/api/v1/admin/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ mode: 'password', name: 'Sara', email: 'taken@example.org', role: 'editor', password: 'Vt7#kq2Lm9!zP', mustChangePassword: true, notify: true });
    req.flush({ code: 'EMAIL_TAKEN' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(c.createErrors()).toEqual({ email: 'البريد مستخدم مسبقًا.' });
  });

  it('posts mode=invite without a password', () => {
    const { http, c } = render();
    c.openCreate();
    c.newMode = 'invite';
    c.newName = 'Ali';
    c.newEmail = 'ali@example.org';
    c.create();
    expect(http.expectOne('/api/v1/admin/users').request.body).toEqual({ mode: 'invite', name: 'Ali', email: 'ali@example.org', role: 'editor' });
  });

  it('hides the password section when editing yourself, with the account link', () => {
    const { fixture, el, c } = render();
    c.openEdit(c.users()[0]);
    fixture.detectChanges();
    expect(el.querySelector('#uPass')).toBeNull();
    expect(el.querySelector('.pw-set a')?.getAttribute('href')).toBe('/admin/account/password');
    c.openEdit(c.users()[1]);
    fixture.detectChanges();
    expect(el.querySelector('#uPass')).not.toBeNull();
  });

  it("sets another user's password only when one was typed", () => {
    const { http, c } = render();
    c.openEdit(c.users()[1]);
    c.editPassword.set('Vt7#kq2Lm9!zP');
    c.saveEdit(c.users()[1]);
    http.expectOne('/api/v1/admin/users/2').flush(user('2'));
    const pw = http.expectOne('/api/v1/admin/users/2/password');
    expect(pw.request.body).toEqual({ password: 'Vt7#kq2Lm9!zP', mustChangePassword: true, revokeSessions: true });
  });

  it('shows "invite pending" with a resend action, and lock/unlock asks first', () => {
    const { fixture, el, http, c } = render();
    expect(el.textContent).toContain('دعوة معلّقة');
    const resend = Array.from(el.querySelectorAll('.tbl button')).find((b) => b.textContent!.trim() === 'إعادة إرسال الدعوة') as HTMLButtonElement;
    resend.click();
    http.expectOne('/api/v1/admin/users/2/resend-invite').flush(user('2'));
    c.lockTarget.set(c.users()[2]);
    fixture.detectChanges();
    http.expectNone('/api/v1/admin/users/3');
    c.confirmLock();
    expect(http.expectOne('/api/v1/admin/users/3').request.body).toEqual({ isLocked: false });
  });
});

describe('userFormErrors', () => {
  const t = { emailTaken: 'taken', rules: { length: 'len', repeated_char: 'rep', contains_identity: 'id', common: 'common' } };
  const err = (status: number, error: unknown) => ({ status, error, code: (error as { code?: string }).code }) as unknown as ApiError;
  it('maps WEAK_PASSWORD by rule and VALIDATION_FAILED by issue path', () => {
    expect(userFormErrors(err(400, { code: 'WEAK_PASSWORD', field: 'password', rule: 'common' }), t, 'ar')).toEqual({ password: 'common' });
    expect(userFormErrors(err(400, { code: 'VALIDATION_FAILED', issues: [{ path: ['password'] }, { path: ['email'] }] }), t, 'ar')).toEqual({ password: 'len', email: expect.any(String) });
  });
  it('leaves other errors to a toast', () => {
    expect(userFormErrors(err(409, { code: 'LAST_ADMIN' }), t, 'ar')).toEqual({});
  });
});
