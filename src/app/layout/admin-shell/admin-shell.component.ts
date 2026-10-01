import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, PLATFORM_ID, ViewEncapsulation, computed, effect, inject, signal, viewChild, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, finalize, map } from 'rxjs';
import { LocaleService, dirFor } from '../../core/locale.service';
import { AdminAuthService } from '../../core/admin-auth.service';
import { SideNavComponent } from '../../shared/ui/side-nav/side-nav.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ThemeToggleComponent } from '../../shared/ui/theme-toggle/theme-toggle.component';
import { HeaderComponent } from '../header/header.component';
import { buildAdminNav } from '../../features/admin/admin-nav-data';
import { AdminOverviewStore } from '../../features/admin/admin-overview.store';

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
 * `ViewEncapsulation.None` + `styleUrl: './admin.css'` is deliberate, not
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
  imports: [RouterOutlet, SideNavComponent, HeaderComponent, IconComponent, ThemeToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './admin.css',
  template: `
    <div class="adm-page">
      <app-header />
      <!--
        Phones/tablets (<1000px): a sticky bar with the admin menu button and
        the name of the screen you're on. This replaces the small "Menu" chip
        that used to sit under the public header next to the public site's
        own burger — two menu buttons on one screen, the one people tapped
        first opening the public site's navigation. admin.css hides the
        public burger inside .adm-page, so there is exactly one menu here.
      -->
      <div class="adm-bar">
        <button
          #menuBtn
          type="button"
          class="adm-bar-btn"
          [attr.aria-expanded]="navOpen()"
          aria-controls="adm-side"
          (click)="navOpen.set(!navOpen())"
        >
          <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
          {{ dict().nav.menu }}
        </button>
        <span class="adm-bar-title">{{ currentLabel() }}</span>
      </div>
      <div class="adm">
        <div class="adm-side-scrim" [class.open]="navOpen()" (click)="navOpen.set(false)"></div>
        <aside class="adm-side" id="adm-side" [class.open]="navOpen()">
          <div class="who">
            <span class="av">{{ initial() }}</span>
            <div>
              <b>{{ auth.user()?.name }}</b>
              <span>{{ auth.user()?.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span>
            </div>
            <button #closeBtn type="button" class="adm-side-x" (click)="navOpen.set(false)" [attr.aria-label]="dict().close">&times;</button>
          </div>
          <app-side-nav [entries]="navEntries()" [ariaLabel]="dict().admin.title" [collapsible]="true" [filterable]="true" storageKey="adm-nav" />
          <!-- Pinned to the bottom of the column (desktop) and the drawer
               (phones): the nav above it scrolls on its own (admin.css).
               The theme toggle sits above Logout (docs/42 §4.4). -->
          <div class="adm-side-foot">
            <app-theme-toggle variant="row" />
            <button type="button" class="adm-logout" (click)="logout()" [disabled]="loggingOut()">
              <app-icon class="ico" name="logout" /> {{ dict().admin.logout }}
            </button>
          </div>
        </aside>
        <main class="adm-main">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class AdminShellComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AdminAuthService);
  private readonly overview = inject(AdminOverviewStore);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly navOpen = signal(false);
  private readonly menuBtn = viewChild<ElementRef<HTMLButtonElement>>('menuBtn');
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Label of the nav entry for the current screen, for the phone bar. The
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
  readonly initial = () => (this.auth.user()?.name ?? '?').trim().charAt(0).toUpperCase();

  constructor() {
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

    // Below 1000px the nav is an off-canvas drawer (admin.css) — close it
    // on every navigation so picking a screen doesn't leave the drawer
    // open over it.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.navOpen.set(false));

    // Drawer open: lock the page behind it (admin.css only applies the lock
    // below 1000px) and move focus into it; closed: hand focus back to the
    // menu button — but only if focus was inside the drawer, so a route
    // change that closes it doesn't yank focus from the new screen.
    const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    let wasOpen = false;
    effect(() => {
      const open = this.navOpen();
      if (!isBrowser) return;
      this.document.body.classList.toggle('adm-lock', open);
      if (open) {
        queueMicrotask(() => this.closeBtn()?.nativeElement.focus());
      } else if (wasOpen && this.document.activeElement?.closest('.adm-side')) {
        this.menuBtn()?.nativeElement.focus();
      }
      wasOpen = open;
    });
    this.destroyRef.onDestroy(() => {
      if (isBrowser) this.document.body.classList.remove('adm-lock');
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.navOpen()) this.navOpen.set(false);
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
