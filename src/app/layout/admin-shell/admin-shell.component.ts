import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, Injector, PLATFORM_ID, ViewEncapsulation, afterNextRender, computed, effect, inject, signal, viewChild, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, finalize, map } from 'rxjs';
import { LocaleService, dirFor } from '../../core/locale.service';
import { AdminAuthService } from '../../core/admin-auth.service';
import { SideNavComponent } from '../../shared/ui/side-nav/side-nav.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ThemeToggleComponent } from '../../shared/ui/theme-toggle/theme-toggle.component';
import { HeaderComponent } from '../header/header.component';
import { buildAdminNav } from '../../features/admin/admin-nav-data';
import { AdminOverviewStore } from '../../features/admin/admin-overview.store';
import { ApiVersionService } from '../../core/api-version.service';
import { ReauthDialogComponent } from '../../features/admin/kernel/reauth-dialog.component';

/** localStorage key for the ≥1280px expanded/rail choice. */
export const SIDE_MODE_KEY = 'adm-side-mode';
/** A sidebar this narrow (or narrower) is the rail: 72px, by CSS. */
const RAIL_MAX = 120;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Wraps every authenticated `/admin/*` route (plan B2) — public header,
 * side nav, `<router-outlet>` for the screen itself. Parent of the `canActivate:
 * [adminAuthGuard]` route in `admin.routes.ts`, so it only ever mounts for
 * a signed-in session; `AdminAuthService.user()` is never null here.
 *
 * Renders the public `<app-header>` above the admin grid (plan P2.2) — the
 * approved design keeps the public site chrome visible above every admin
 * screen (designs/screenshots/11-13) rather than a separate admin topbar.
 * `HeaderComponent` takes no inputs and reads only `LocaleService` and the
 * static `nav-data.ts` constants, so it drops in here with no route-data
 * dependency (admin routes deliberately carry none — see below).
 *
 * `ViewEncapsulation.None` + `styleUrls: ['./admin.css', …]` is deliberate, not
 * an oversight: Angular's default view encapsulation only reaches a
 * component's own template, not content rendered through
 * `<router-outlet>` (each routed screen gets its own `_ngcontent-*`
 * attribute, which a scoped stylesheet here would never match). Since
 * every one of the ~20 screens B4-B8 build needs the same `.panel`/`.tbl`/
 * `.edgrid`/etc. vocabulary, the alternative — every one of those
 * components repeating (or `::ng-deep`-piercing) the same rules — is far
 * worse than one intentionally-unencapsulated stylesheet scoped, by
 * construction, to a lazy chunk that only ever loads for `/admin`. B0's
 * own check (distinct admin chunk, unchanged public initial bundle)
 * catches a regression here for free — component styles are chunked with
 * the component, never folded into the global `styles.css`.
 *
 * No `<app-toast>` here (B2, docs/39 P1 item 6): `app.component.ts` already
 * mounts one at the app root, above every `<router-outlet>` including this
 * shell's own — a second instance here rendered two toasts bound to the
 * same singleton `ToastService`, invisible for a plain message (both sit
 * at the identical fixed position) but not once B2 gave the toast a
 * clickable action button: two overlapping buttons for one action.
 */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, SideNavComponent, HeaderComponent, IconComponent, ThemeToggleComponent, ReauthDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  // admin.css: the routed screens' shared vocabulary (also the guest
  // shell's). admin-shell.component.css: this shell's own chrome — the bar,
  // the sidebar column/rail/drawer (doc 50 §8). Both unencapsulated.
  styleUrls: ['./admin.css', './admin-shell.component.css'],
  template: `
    <div class="adm-page">
      <!-- .rail: the ≥1280px collapse choice, applied only after hydration
           (SSR always renders the expanded sidebar). 1000–1279px is a rail
           by CSS alone (admin-shell.component.css). -->
      <div class="adm" [class.rail]="rail()">
        <div class="adm-side-scrim" [class.open]="navOpen()" (click)="closeNav()"></div>
        <aside
          #side
          class="adm-side"
          id="adm-side"
          [class.open]="navOpen()"
          (keydown)="onSideKeydown($event)"
          (mouseover)="showTip($event)"
          (focusin)="showTip($event)"
          (mouseleave)="tip.set(null)"
          (focusout)="tip.set(null)"
          (wheel)="tip.set(null)"
        >
          <div class="adm-side-head">
            <!-- AFRICA-FIX-9: the account, as the card at the top of the
                 sidebar (it was the avatar in the top bar). Same menu: your
                 account, sign out, and for admins the running API version. -->
            <div class="adm-acct-wrap" [class.open]="acctOpen()">
              <button
                #acctBtn
                type="button"
                class="adm-user"
                aria-haspopup="menu"
                aria-controls="adm-acct"
                [attr.aria-expanded]="acctOpen()"
                [attr.aria-label]="dict().admin.myAccount + ': ' + (auth.user()?.name ?? '')"
                (click)="toggleAcct($event)"
                (keydown)="onAcctTriggerKeydown($event)"
              >
                <span class="av" aria-hidden="true">{{ initial() }}</span>
                <span class="who-t">
                  <b>{{ auth.user()?.name }}</b>
                  <span>{{ auth.user()?.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span>
                </span>
                <i class="car" aria-hidden="true"></i>
              </button>
              @if (acctOpen()) {
                <div
                  #acctMenu
                  id="adm-acct"
                  class="adm-acct"
                  role="menu"
                  [attr.aria-label]="dict().admin.myAccount"
                  [style.top.px]="acctPos()?.top"
                  [style.left.px]="acctPos()?.left"
                  [style.right.px]="acctPos()?.right"
                  [style.width.px]="acctPos()?.width"
                  (keydown)="onAcctMenuKeydown($event)"
                >
                  <a role="menuitem" class="adm-acct-item" routerLink="/admin/account/password" (click)="closeAcct()">
                    <app-icon class="ico" name="user" /><span>{{ dict().admin.myAccount }}</span>
                  </a>
                  <button role="menuitem" type="button" class="adm-acct-item adm-logout" (click)="logout()" [disabled]="loggingOut()">
                    <app-icon class="ico" name="logout" /><span>{{ dict().admin.logout }}</span>
                  </button>
                  @if (auth.isAdmin() && apiVersion(); as v) {
                    <!-- AFRICA-FIX H5: the running API and its database's migration, admins only. -->
                    <p class="adm-version" dir="ltr" [attr.title]="dict().admin.apiVersion">API {{ v.commit }} · {{ v.lastMigration ?? '—' }}</p>
                  }
                </div>
              }
            </div>
            <button #closeBtn type="button" class="adm-side-x" (click)="closeNav()" [attr.aria-label]="dict().close">&times;</button>
          </div>
          <app-side-nav [entries]="navEntries()" [ariaLabel]="dict().admin.title" [collapsible]="true" [filterable]="true" storageKey="adm-nav" />
        </aside>
        <!-- The rail's labels (hover / keyboard focus). Outside the aside, so
             the nav list's own overflow can't clip it; aria-hidden because
             every rail control already carries the same aria-label. -->
        @if (tip(); as t) {
          <div class="adm-tip" aria-hidden="true" [style.top.px]="t.top" [style.left.px]="t.left" [style.right.px]="t.right">{{ t.text }}</div>
        }
        <!-- AFRICA-FIX-11: the sidebar runs the full height of the page; the
             site header, the bar and the screen share the column beside it. -->
        <div class="adm-col">
          <app-header [attr.inert]="navOpen() ? '' : null" />
          <!--
            Sticky at every width (doc 50 §8): the menu button (<1000px only),
            the name of the screen you're on, then the one theme toggle on the
            admin and the signed-in user. The public header above scrolls away;
            its own burger and theme toggle are hidden inside .adm-page, so
            there is exactly one of each here.
          -->
          <div class="adm-bar" [attr.inert]="navOpen() ? '' : null">
            <!-- AFRICA-FIX-11: the one sidebar toggle, at every width — ≥1280px it
                 shrinks the sidebar to icons and back (remembered); 1000–1279px it
                 opens the full sidebar over the icon rail; <1000px the drawer. -->
            <button
              #menuBtn
              type="button"
              class="adm-bar-btn"
              [attr.aria-expanded]="wide() ? !rail() : navOpen()"
              [attr.aria-label]="wide() ? (rail() ? dict().admin.sideExpand : dict().admin.sideCollapse) : dict().nav.menu"
              aria-controls="adm-side"
              (click)="onMenuBtn(menuBtn)"
            >
              <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="lbl">{{ dict().nav.menu }}</span>
            </button>
            <span class="adm-bar-title">{{ currentLabel() }}</span>
            <div class="adm-bar-end">
              <app-theme-toggle />
            </div>
          </div>
          <main class="adm-main" [attr.inert]="navOpen() ? '' : null">
            <router-outlet />
          </main>
        </div>
      </div>
    </div>
    <!-- Review W2: sign in again over an unsaved draft, instead of leaving it. -->
    <app-reauth-dialog />
  `,
})
export class AdminShellComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly auth = inject(AdminAuthService);
  private readonly overview = inject(AdminOverviewStore);
  private readonly versionSvc = inject(ApiVersionService);
  /** AFRICA-FIX H5: the API's commit and last migration (admins only, browser only). */
  readonly apiVersion = this.versionSvc.version;

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  /** The drawer (<1000px) or the overlay over the rail (1000–1279px). */
  readonly navOpen = signal(false);
  /** ≥1280px: the 72px rail instead of the 264px sidebar. */
  readonly rail = signal(false);
  readonly tip = signal<{ text: string; top: number; left: number | null; right: number | null } | null>(null);
  private readonly side = viewChild<ElementRef<HTMLElement>>('side');
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  private readonly sideNav = viewChild(SideNavComponent);
  /** Whoever opened the drawer/overlay gets focus back when it closes. */
  private opener: HTMLElement | null = null;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Label of the nav entry for the current screen, for the bar. The
   * longest matching link wins, so /admin/news beats /admin (overview). */
  readonly currentLabel = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    let best: { label: string; len: number } | null = null;
    for (const entry of this.navEntries()) {
      const link = (entry.routerLink as string[]).join('/').replace(/\/+/g, '/');
      if ((path === link || path.startsWith(link + '/')) && (!best || link.length > best.len)) best = { label: entry.label, len: link.length };
    }
    return best?.label ?? this.dict().nav.admin;
  });

  // Per-row counts (plan P3, screenshot 11) come from the same
  // `GET admin/overview` the overview screen renders — shared through
  // `AdminOverviewStore` so the shell doesn't fire its own copy of that
  // request just for the nav.
  // A computed, not a plain arrow (docs/42 §1): the arrow rebuilt all ~29
  // entries on every change detection, and both the template and
  // `currentLabel` read it.
  readonly navEntries = computed(() => buildAdminNav(this.dict(), this.auth.isAdmin(), this.overview.data()));
  readonly loggingOut = signal(false);
  /** AFRICA-FIX-8: the account menu under the avatar in the bar. */
  readonly acctOpen = signal(false);
  readonly acctPos = signal<{ top: number; width: number; left: number | null; right: number | null } | null>(null);
  private readonly acctBtn = viewChild<ElementRef<HTMLButtonElement>>('acctBtn');
  private readonly acctMenu = viewChild<ElementRef<HTMLElement>>('acctMenu');
  readonly initial = () => (this.auth.user()?.name ?? '?').trim().charAt(0).toUpperCase();

  constructor() {
    // AFRICA-FIX H5: fetched in the browser only, and only for an admin.
    effect(() => {
      if (this.isBrowser && this.auth.isAdmin()) untracked(() => this.versionSvc.load());
    });
    // No `:lang` route segment under `/admin` (plan B0) — `LocaleService`
    // starts at its own default ('ar') and this is the only place that
    // default is ever applied to `<html>` for the admin tree, mirroring
    // what `ShellComponent` does for the public one.
    this.applyDir();
    // Doc 50 §6.4: no overview/count fetches while a password change is
    // owed (they would only 403) — they start once it's done.
    effect(() => {
      if (this.auth.isAuthenticated() && !this.auth.mustChangePassword()) untracked(() => this.overview.ensureLoaded());
    });

    // Close the drawer/overlay on every navigation, so picking a screen
    // doesn't leave it open over that screen.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.closeNav();
      this.closeAcct();
    });

    // Browser-only, after hydration: the stored ≥1280px choice (SSR always
    // renders the expanded markup, so the server and the first client render
    // agree), and closing the overlay if the window grows past 1280px, where
    // there is no overlay and `inert` would otherwise lock the page.
    afterNextRender(() => {
      try {
        this.rail.set(localStorage.getItem(SIDE_MODE_KEY) === 'rail');
      } catch {
        // Storage blocked — stay expanded.
      }
      const wide = this.document.defaultView?.matchMedia?.('(min-width: 1280px)');
      if (wide) {
        this.wide.set(wide.matches);
        const onChange = (e: MediaQueryListEvent) => {
          this.wide.set(e.matches);
          if (e.matches && this.navOpen()) this.navOpen.set(false);
        };
        wide.addEventListener('change', onChange);
        this.destroyRef.onDestroy(() => wide.removeEventListener('change', onChange));
      }
    });

    // Open: lock the page behind it (CSS applies the lock below 1280px only),
    // move focus to the close button and bring the current screen's row into
    // view. Closed: hand focus back to whoever opened it — but only if focus
    // was inside the sidebar, so a route change that closes it doesn't yank
    // focus from the new screen.
    let wasOpen = false;
    effect(() => {
      const open = this.navOpen();
      if (!this.isBrowser) return;
      this.document.body.classList.toggle('adm-lock', open);
      if (open) {
        afterNextRender(
          () => {
            this.closeBtn()?.nativeElement.focus();
            this.sideNav()?.revealActive();
          },
          { injector: this.injector },
        );
      } else if (wasOpen && this.document.activeElement?.closest('.adm-side')) {
        this.opener?.focus();
      }
      wasOpen = open;
    });
    this.destroyRef.onDestroy(() => {
      if (this.isBrowser) this.document.body.classList.remove('adm-lock');
    });
  }

  /** ≥1280px: the column (and the rail toggle); below that, the rail / drawer. */
  readonly wide = signal(false);

  onMenuBtn(opener: HTMLElement): void {
    if (this.wide()) this.toggleRail();
    else this.toggleNav(opener);
  }

  toggleNav(opener: HTMLElement): void {
    if (this.navOpen()) {
      this.closeNav();
      return;
    }
    this.opener = opener;
    this.navOpen.set(true);
  }

  closeNav(): void {
    if (this.navOpen()) this.navOpen.set(false);
  }

  /** ≥1280px only (the button is hidden elsewhere): expanded ⇄ rail,
   * remembered across visits. */
  toggleRail(): void {
    const rail = !this.rail();
    this.rail.set(rail);
    this.tip.set(null);
    try {
      localStorage.setItem(SIDE_MODE_KEY, rail ? 'rail' : 'expanded');
    } catch {
      // Private browsing — the choice just won't survive a reload.
    }
  }

  /** Focus trap while the drawer/overlay is open: Tab and Shift+Tab cycle
   * through the sidebar's own visible controls. (Everything else is `inert`
   * meanwhile, so without this Tab would leave for the browser chrome.) */
  onSideKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.navOpen()) return;
    const side = this.side()?.nativeElement;
    if (!side) return;
    const items = [...side.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true }),
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !side.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !side.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  /** The rail's tooltip: the hovered (or keyboard-focused) control's
   * aria-label beside it. Only while the sidebar is actually a rail — its
   * width decides, so the CSS-only 1000–1279px rail needs no JS mode. */
  showTip(event: Event): void {
    const side = this.side()?.nativeElement;
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('a[aria-label], button[aria-label]');
    if (!side || !target || side.clientWidth > RAIL_MAX || (event.type === 'focusin' && !target.matches(':focus-visible'))) {
      if (this.tip()) this.tip.set(null);
      return;
    }
    const r = target.getBoundingClientRect();
    const rtl = this.document.documentElement.dir === 'rtl';
    const gap = 8;
    this.tip.set({
      text: target.getAttribute('aria-label') ?? '',
      top: r.top + r.height / 2,
      left: rtl ? null : r.right + gap,
      right: rtl ? this.document.documentElement.clientWidth - r.left + gap : null,
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.acctOpen()) {
      this.closeAcct(true);
      return;
    }
    this.closeNav();
    this.tip.set(null);
  }

  // ---- AFRICA-FIX-8: the account menu ----

  /**
   * The menu is `position: fixed`, placed from the card's rectangle: under
   * the card in the full sidebar, beside it in the 72px rail (the sidebar
   * clips its overflow, so an absolutely placed menu would be cut off there).
   */
  private placeAcct(): void {
    const btn = this.acctBtn()?.nativeElement;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const vw = this.document.documentElement.clientWidth;
    const rtl = this.document.documentElement.dir === 'rtl';
    const inRail = r.width < RAIL_MAX;
    const width = Math.min(Math.max(r.width, 240), vw - 24);
    if (inRail) {
      this.acctPos.set({ top: r.top, width, left: rtl ? null : r.right + 8, right: rtl ? vw - r.left + 8 : null });
    } else {
      this.acctPos.set({ top: r.bottom + 6, width, left: rtl ? null : r.left, right: rtl ? vw - r.right : null });
    }
  }

  toggleAcct(event: Event): void {
    // Not stopPropagation: the document listener below ignores clicks inside the wrapper.
    event.preventDefault();
    if (this.acctOpen()) this.closeAcct();
    else this.openAcct(false);
  }

  closeAcct(restoreFocus = false): void {
    if (!this.acctOpen()) return;
    this.acctOpen.set(false);
    if (restoreFocus) this.acctBtn()?.nativeElement.focus();
  }

  /** The menu is placed from the card's position; a resize would leave it adrift. */
  @HostListener('window:resize')
  onResize(): void {
    this.closeAcct();
  }

  /** A click anywhere outside the menu and its button closes it. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.acctOpen()) return;
    const target = event.target as Node | null;
    const wrap = this.acctBtn()?.nativeElement.parentElement;
    if (target && wrap?.contains(target)) return;
    this.closeAcct();
  }

  onAcctTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.openAcct(true, event.key === 'ArrowUp' ? -1 : 0);
    }
  }

  onAcctMenuKeydown(event: KeyboardEvent): void {
    const items = this.acctItems();
    if (!items.length) return;
    const at = items.indexOf(this.document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = (at + 1) % items.length;
    else if (event.key === 'ArrowUp') next = (at - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Tab') this.closeAcct();
    if (next !== null) {
      event.preventDefault();
      items[next].focus();
    }
  }

  private openAcct(focusItem: boolean, index = 0): void {
    this.placeAcct();
    this.acctOpen.set(true);
    if (!focusItem) return;
    afterNextRender(
      () => {
        const items = this.acctItems();
        items.at(index)?.focus();
      },
      { injector: this.injector },
    );
  }

  private acctItems(): HTMLElement[] {
    const menu = this.acctMenu()?.nativeElement;
    return menu ? [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')] : [];
  }

  // The locale toggle itself now lives on `<app-header>` (plan P2.2), whose
  // `switchLocale()` flips `LocaleService` and applies `dir`/`lang` in
  // place when it detects no `:lang` route segment — exactly what this
  // method used to do for the deleted admin topbar button. Kept here only
  // to set the *initial* dir/lang at construction (below), since nothing
  // else does that for the admin tree.
  private applyDir(): void {
    this.document.documentElement.lang = this.locale();
    this.document.documentElement.dir = dirFor(this.locale());
  }

  // Leaves for the login screen whether or not the API call succeeds:
  // `AdminAuthService.logout()` clears the local session on both paths, so
  // a failed request (offline, session already gone) still signs this tab
  // out. Before, an error left the button doing nothing at all.
  logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.auth
      .logout()
      .pipe(
        finalize(() => {
          this.loggingOut.set(false);
          void this.router.navigateByUrl('/admin/login');
        }),
      )
      .subscribe({ error: () => {} });
  }
}
