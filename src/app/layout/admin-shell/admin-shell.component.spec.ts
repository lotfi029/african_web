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

  // AFRICA-FIX-9: the account is the card at the top of the sidebar; the bar has none.
  it('puts the account card first in the sidebar, and none in the bar', async () => {
    const { el } = await render();
    expect(el.querySelector('.adm-bar .adm-user')).toBeNull();
    const card = el.querySelector('#adm-side .adm-side-head button.adm-user')!;
    expect(card).not.toBeNull();
    expect(card.querySelector('.who-t b')?.textContent?.trim()).toBe('Admin');
    expect(card.querySelector('.who-t span')?.textContent?.trim()).toBeTruthy();
  });

  // AFRICA-FIX-11: the sidebar is the page's first column; header, bar and screen share the second.
  it('puts the site header, the bar and the screen beside the sidebar', async () => {
    const { el } = await render();
    const col = el.querySelector('.adm > .adm-col')!;
    expect(col).not.toBeNull();
    expect(col.querySelector(':scope > app-header')).not.toBeNull();
    expect(col.querySelector(':scope > .adm-bar')).not.toBeNull();
    expect(col.querySelector(':scope > .adm-main')).not.toBeNull();
    expect(el.querySelector('.adm > .adm-side')).not.toBeNull();
    expect(el.querySelector('.adm-side-foot')).toBeNull();
  });

  it('the bar toggle shrinks the sidebar to icons on a wide screen, and opens the drawer otherwise', async () => {
    const { fixture, el, shell } = await render();
    const btn = el.querySelector<HTMLButtonElement>('.adm-bar-btn')!;
    shell.wide.set(true);
    fixture.detectChanges();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    btn.click();
    fixture.detectChanges();
    expect(shell.rail()).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(shell.navOpen()).toBe(false);
    btn.click();
    fixture.detectChanges();
    expect(shell.rail()).toBe(false);

    shell.wide.set(false);
    fixture.detectChanges();
    btn.click();
    fixture.detectChanges();
    expect(shell.navOpen()).toBe(true);
    shell.onEscape();
  });

  it('the account card opens a menu with my account and sign out', async () => {
    const { fixture, el } = await render();
    const trigger = el.querySelector<HTMLButtonElement>('#adm-side button.adm-user')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.adm-acct')).toBeNull();

    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = el.querySelector('.adm-acct')!;
    expect(menu.getAttribute('role')).toBe('menu');
    const items = [...menu.querySelectorAll('[role="menuitem"]')];
    expect(items.length).toBe(2);
    expect(items[0].getAttribute('href')).toBe('/admin/account/password');
    expect(items[1].classList.contains('adm-logout')).toBe(true);

    trigger.click();
    fixture.detectChanges();
    expect(el.querySelector('.adm-acct')).toBeNull();
  });

  it('sign out in the menu calls logout()', async () => {
    const { fixture, el, shell } = await render();
    const spy = vi.spyOn(shell, 'logout').mockImplementation(() => {});
    el.querySelector<HTMLButtonElement>('.adm-user')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.adm-acct .adm-logout')!.click();
    expect(spy).toHaveBeenCalledOnce();
  });

  it('closes on Escape (focus back on the avatar) and on a click outside', async () => {
    const { fixture, el, shell } = await render();
    const trigger = el.querySelector<HTMLButtonElement>('.adm-user')!;
    trigger.click();
    fixture.detectChanges();
    shell.onEscape();
    fixture.detectChanges();
    expect(el.querySelector('.adm-acct')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(el.querySelector('.adm-acct')).toBeNull();
  });

  it('ArrowDown on the avatar opens the menu on its first item, and arrows cycle', async () => {
    const { fixture, el } = await render();
    const trigger = el.querySelector<HTMLButtonElement>('.adm-user')!;
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...el.querySelectorAll<HTMLElement>('.adm-acct [role="menuitem"]')];
    expect(document.activeElement).toBe(items[0]);
    items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items[1]);
    items[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items[0]);
  });

  // AFRICA-FIX H5: the API build and its database migration, in the account menu, for an admin.
  it('shows the API commit and last migration to an admin', async () => {
    const { fixture, el } = await render(undefined, { commit: 'b8fe672', lastMigration: '015_partner_pages.sql' });
    expect(versionStub.load).toHaveBeenCalledOnce();
    el.querySelector<HTMLButtonElement>('.adm-user')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.adm-acct .adm-version')?.textContent?.trim()).toBe('API b8fe672 · 015_partner_pages.sql');
  });

  it('never shows it to an editor', async () => {
    const { fixture, el } = await render({ name: 'Ed', role: 'editor' }, { commit: 'b8fe672', lastMigration: '015_partner_pages.sql' });
    expect(versionStub.load).not.toHaveBeenCalled();
    el.querySelector<HTMLButtonElement>('.adm-user')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.adm-acct')).not.toBeNull();
    expect(el.querySelector('.adm-version')).toBeNull();
  });

  it('shows no version line until /health has answered', async () => {
    const { fixture, el } = await render();
    el.querySelector<HTMLButtonElement>('.adm-user')!.click();
    fixture.detectChanges();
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
