import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AdminShellComponent } from './admin-shell.component';
import { AdminAuthService } from '../../core/admin-auth.service';
import { AdminOverviewStore } from '../../features/admin/admin-overview.store';

// docs/42 §2: Logout at the foot of the sidebar. The template itself (header,
// side nav) is swapped out — this covers the component's own logout flow.
describe('AdminShellComponent logout', () => {
  function setup() {
    const result = new Subject<void>();
    const auth = {
      logout: vi.fn(() => result.asObservable()),
      user: () => ({ name: 'Admin', role: 'admin' }),
      isAdmin: () => true,
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminAuthService, useValue: auth },
        { provide: AdminOverviewStore, useValue: { data: () => null, ensureLoaded: () => {} } },
      ],
    });
    TestBed.overrideComponent(AdminShellComponent, { set: { template: '', imports: [] } });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockReturnValue(Promise.resolve(true));
    const fixture = TestBed.createComponent(AdminShellComponent);
    return { shell: fixture.componentInstance, auth, result, navigate };
  }

  it('disables itself while the request is in flight, then goes to the login page', () => {
    const { shell, result, navigate } = setup();
    shell.logout();
    expect(shell.loggingOut()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();

    result.next();
    result.complete();

    expect(shell.loggingOut()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/admin/login');
  });

  it('still goes to the login page when the API call fails', () => {
    const { shell, result, navigate } = setup();
    shell.logout();
    result.error(new Error('offline'));

    expect(shell.loggingOut()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/admin/login');
  });

  it('ignores a second click while the first is in flight', () => {
    const { shell, auth } = setup();
    shell.logout();
    shell.logout();
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  it('builds the nav entries once and reuses them', () => {
    const { shell } = setup();
    expect(shell.navEntries()).toBe(shell.navEntries());
  });
});
