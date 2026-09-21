import { ChangeDetectionStrategy, Component, DestroyRef, ViewEncapsulation, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { LocaleService, dirFor } from '../../core/locale.service';
import { AdminAuthService } from '../../core/admin-auth.service';
import { ToastComponent } from '../../shared/ui/toast/toast.component';
import { SideNavComponent } from '../../shared/ui/side-nav/side-nav.component';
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
 */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, SideNavComponent, ToastComponent, HeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './admin.css',
  template: `
    <app-header />
    <div class="adm">
      <div class="adm-side-scrim" [class.open]="navOpen()" (click)="navOpen.set(false)"></div>
      <aside class="adm-side" [class.open]="navOpen()">
        <div class="who">
          <span class="av">{{ initial() }}</span>
          <div>
            <b>{{ auth.user()?.name }}</b>
            <span>{{ auth.user()?.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span>
          </div>
        </div>
        <app-side-nav [entries]="navEntries()" [ariaLabel]="dict().admin.title" />
        <button type="button" class="logout-link" (click)="logout()">{{ dict().admin.logout }}</button>
      </aside>
      <div>
        <button type="button" class="btn btn-quiet xs adm-mobile-toggle" [attr.aria-expanded]="navOpen()" (click)="navOpen.set(!navOpen())">
          {{ dict().nav.menu }}
        </button>
        <main class="adm-main">
          <router-outlet />
        </main>
      </div>
    </div>
    <app-toast />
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

  // Per-row counts (plan P3, screenshot 11) come from the same
  // `GET admin/overview` the overview screen renders — shared through
  // `AdminOverviewStore` so the shell doesn't fire its own copy of that
  // request just for the nav.
  readonly navEntries = () => buildAdminNav(this.dict(), this.auth.isAdmin(), this.overview.data());
  readonly initial = () => (this.auth.user()?.name ?? '?').trim().charAt(0).toUpperCase();

  constructor() {
    // No `:lang` route segment under `/admin` (plan B0) — `LocaleService`
    // starts at its own default ('ar') and this is the only place that
    // default is ever applied to `<html>` for the admin tree, mirroring
    // what `ShellComponent` does for the public one.
    this.applyDir();
    this.overview.ensureLoaded();

    // Below 940px the nav is an off-canvas drawer (admin.css) — close it
    // on every navigation so picking a screen doesn't leave the drawer
    // open over it.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.navOpen.set(false));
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

  logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/admin/login'));
  }
}
