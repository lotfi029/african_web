import { afterEach, describe, expect, it, vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AdminShellComponent, SIDE_MODE_KEY } from './admin-shell.component';
import { HeaderComponent } from '../header/header.component';
import { AdminAuthService } from '../../core/admin-auth.service';
import { AdminOverviewStore } from '../../features/admin/admin-overview.store';
import { ApiVersionService } from '../../core/api-version.service';
import { signal } from '@angular/core';

// docs/42 §2: Logout at the foot of the sidebar. The template itself (header,
// side nav) is swapped out — this covers the component's own logout flow.
describe('AdminShellComponent logout', () => {
  function setup() {
    const result = new Subject<void>();
    const auth = {
      logout: vi.fn(() => result.asObservable()),
      user: () => ({ name: 'Admin', role: 'admin' }),
      isAdmin: () => true,
      isAuthenticated: () => true,
      mustChangePassword: () => false,
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminAuthService, useValue: auth },
        { provide: AdminOverviewStore, useValue: { data: () => null, ensureLoaded: () => {} } },
        { provide: ApiVersionService, useValue: { version: signal(null), load: vi.fn() } },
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

// Doc 50 §8: the real template, with the public header stubbed out.
@Component({ selector: 'app-header', template: '' })
class StubHeaderComponent {}

describe('AdminShellComponent sidebar v2', () => {
  afterEach(() => {
    localStorage.removeItem(SIDE_MODE_KEY);
    document.body.classList.remove('adm-lock');
  });

  let versionStub: { version: ReturnType<typeof signal<{ commit: string; lastMigration: string | null } | null>>; load: ReturnType<typeof vi.fn> };
  async function render(user: Record<string, unknown> = { name: 'Admin', role: 'admin' }, version: { commit: string; lastMigration: string | null } | null = null) {
    const ensureLoaded = vi.fn();
    versionStub = { version: signal(version), load: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminAuthService, useValue: { logout: vi.fn(), user: () => user, isAdmin: () => user['role'] === 'admin', isAuthenticated: () => true, mustChangePassword: () => !!user['mustChangePassword'] } },
        { provide: AdminOverviewStore, useValue: { data: () => null, ensureLoaded } },
        { provide: ApiVersionService, useValue: versionStub },
      ],
    });
    TestBed.overrideComponent(AdminShellComponent, { remove: { imports: [HeaderComponent] }, add: { imports: [StubHeaderComponent] } });
    const fixture = TestBed.createComponent(AdminShellComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, el, shell: fixture.componentInstance, ensureLoaded };
  }

  it('has exactly one theme toggle, in the bar, and none in the sidebar', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('app-theme-toggle').length).toBe(1);
    expect(el.querySelector('.adm-bar app-theme-toggle')).not.toBeNull();
    expect(el.querySelector('#adm-side app-theme-toggle')).toBeNull();
  });

  it('the sidebar foot holds the user, an account link and logout — nothing else', async () => {
    const { el } = await render();
    const foot = el.querySelector('.adm-side-foot')!;
    expect(foot.querySelector('.who b')?.textContent?.trim()).toBe('Admin');
    const links = [...foot.querySelectorAll('a, button')];
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toBe('/admin/account/password');
    expect(links[1].classList.contains('adm-logout')).toBe(true);
  });

  // AFRICA-FIX H5: the API build and its database migration, under the foot links, for an admin.
  it('shows the API commit and last migration to an admin', async () => {
    const { el } = await render(undefined, { commit: 'b8fe672', lastMigration: '015_partner_pages.sql' });
    expect(versionStub.load).toHaveBeenCalledOnce();
    expect(el.querySelector('.adm-side-foot .adm-version')?.textContent?.trim()).toBe('API b8fe672 · 015_partner_pages.sql');
  });

  it('never shows it to an editor', async () => {
    const { el } = await render({ name: 'Ed', role: 'editor' }, { commit: 'b8fe672', lastMigration: '015_partner_pages.sql' });
    expect(versionStub.load).not.toHaveBeenCalled();
    expect(el.querySelector('.adm-version')).toBeNull();
  });

  it('shows no version line until /health has answered', async () => {
    const { el } = await render();
    expect(el.querySelector('.adm-version')).toBeNull();
  });

  it('every sidebar link has an aria-label, for the icon-only rail', async () => {
    const { el } = await render();
    const links = [...el.querySelectorAll('#adm-side a')];
    expect(links.length).toBeGreaterThan(20);
    for (const a of links) expect(a.getAttribute('aria-label')?.trim()).toBeTruthy();
  });

  it('remembers the collapse choice, and applies a stored one after render', async () => {
    const { fixture, el, shell } = await render();
    expect(el.querySelector('.adm')!.classList.contains('rail')).toBe(false);
    shell.toggleRail();
    fixture.detectChanges();
    expect(localStorage.getItem(SIDE_MODE_KEY)).toBe('rail');
    expect(el.querySelector('.adm')!.classList.contains('rail')).toBe(true);
    shell.toggleRail();
    expect(localStorage.getItem(SIDE_MODE_KEY)).toBe('expanded');

    TestBed.resetTestingModule();
    localStorage.setItem(SIDE_MODE_KEY, 'rail');
    const again = await render();
    again.fixture.detectChanges();
    expect(again.shell.rail()).toBe(true);
    expect(again.el.querySelector('.adm')!.classList.contains('rail')).toBe(true);
  });

  it('marks the bar, the content and the header inert while the drawer is open', async () => {
    const { fixture, el, shell } = await render();
    const inert = () => ['.adm-main', '.adm-bar', 'app-header'].map((s) => el.querySelector(s)!.hasAttribute('inert'));
    expect(inert()).toEqual([false, false, false]);
    shell.toggleNav(el.querySelector<HTMLElement>('.adm-bar-btn')!);
    fixture.detectChanges();
    expect(inert()).toEqual([true, true, true]);
    expect(document.body.classList.contains('adm-lock')).toBe(true);
    shell.onEscape();
    fixture.detectChanges();
    expect(inert()).toEqual([false, false, false]);
    expect(document.body.classList.contains('adm-lock')).toBe(false);
  });

  it('traps Tab and Shift+Tab inside the open drawer', async () => {
    const { fixture, el, shell } = await render();
    shell.toggleNav(el.querySelector<HTMLElement>('.adm-bar-btn')!);
    fixture.detectChanges();
    const side = el.querySelector<HTMLElement>('#adm-side')!;
    const focusables = [...side.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input')];
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const tab = (shiftKey: boolean) => {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
      (document.activeElement as HTMLElement).dispatchEvent(event);
      return event;
    };

    last.focus();
    expect(tab(false).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    expect(tab(true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    // In the middle, Tab is left to the browser.
    focusables[1].focus();
    expect(tab(false).defaultPrevented).toBe(false);
  });

  it('skips the overview and count fetches while the password must be changed', async () => {
    const { ensureLoaded } = await render({ name: 'Admin', role: 'admin', mustChangePassword: true });
    expect(ensureLoaded).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const normal = await render();
    expect(normal.ensureLoaded).toHaveBeenCalledOnce();
  });
});
