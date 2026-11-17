import { Routes, UrlMatchResult, UrlSegment } from '@angular/router';
import { ShellComponent } from './layout/shell/shell.component';
import { langGuard } from './core/lang.guard';
import { homeResolver } from './features/home/home.resolver';
import { beneficiaryPostResolver } from './features/beneficiaries/beneficiary-post.resolver';
import { newsPostResolver } from './features/news/news-post.resolver';
import { memberProfileResolver } from './features/governance/member-profile.resolver';
import { bodyHubResolver } from './features/governance/body-hub.resolver';
import { partnerResolver } from './features/partners/partner.resolver';
import { libraryItemResolver } from './features/library/library-item.resolver';
import { orgStructureResolver } from './features/about/org-structure.resolver';

/**
 * A custom matcher, not `path: ':lang'` (plan L4/D9), because a plain
 * param route matches *any* value in that position — including a
 * top-level typo like `/nonsense` or `/wp-admin` — and Angular's router
 * only backtracks to try a sibling route on a genuine pattern mismatch,
 * never because a guard on the already-matched route later redirects
 * elsewhere. With `path: ':lang'`, langGuard's own redirect-preserving-
 * path fallback (lang.guard.ts) was the only thing standing between a
 * bogus top-level path and a real 404, and it always redirects — so
 * `/nonsense` silently became an HTTP 200 home page, invisible to a
 * crawler or uptime check (this app's own soft-404 bug, and the reason a
 * plain `{path:'**',redirectTo:'ar'}` sibling below it was, in practice,
 * unreachable: `:lang` had already claimed the match before the router
 * ever got to it).
 *
 * This matcher only lets a segment through when it's shaped like an
 * attempted locale code (exactly two letters) — 'ar'/'en' obviously, but
 * also a wrong-but-plausible one like 'fr', so langGuard's
 * redirect-preserving-path behaviour still applies to it exactly as
 * intended ("/fr/library/audios should land on /ar/library/audios, not
 * just /ar"). Anything that isn't even shaped like a locale attempt
 * fails to match here — at the *pattern* level, not a guard — so the
 * router correctly backtracks to the sibling `**` route below, which
 * renders a genuine 404 instead of a silent redirect.
 */
export function langSegmentMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  const first = segments[0];
  if (!first || !/^[a-z]{2}$/i.test(first.path)) return null;
  return { consumed: [first], posParams: { lang: first } };
}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'ar' },
  // Plan B0: must sit here, before langSegmentMatcher and well before the
  // trailing `**` catch-all further down — that bare `**` would otherwise
  // swallow every `/admin/*` request. `langSegmentMatcher` itself cannot
  // match 'admin' (5 letters, the matcher requires exactly 2), so there is
  // no ordering conflict with it either way, but a route appended AFTER
  // the last `**` in this array would never be reached at all.
  //
  // Deliberately not nested under `ShellComponent` and does not inherit
  // `resolve: { home: homeResolver }` (the parent route below sets that,
  // and `paramsInheritanceStrategy: 'always'` in app.config.ts would
  // otherwise propagate it here too) — an admin navigation has no reason
  // to block on a public /home fetch, and the admin route tree has its
  // own layout, not the public header/footer.
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    matcher: langSegmentMatcher,
    component: ShellComponent,
    canActivate: [langGuard],
    // Resolved once per shell activation (plan W2-3), not per page: the
    // footer and gateway both need `SiteSettings`/`Channel[]` from /home on
    // every route, and each used to fetch the whole payload independently
    // — the footer on literally every page, duplicating the home page's
    // own fetch of the exact same endpoint whenever they landed together.
    // `withRouterConfig({ paramsInheritanceStrategy: 'always' })` in
    // app.config.ts makes this visible to routed descendants too, so the
    // home page's own resolve below was removed in favour of this one.
    resolve: { home: homeResolver },
    children: [
      {
        path: '',
        loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'gate',
        loadComponent: () => import('./features/gateway/gate.component').then((m) => m.GateComponent),
      },
      // Library redesign: every entry has its own page; /library opens "all".
      { path: 'library', pathMatch: 'full', redirectTo: 'library/all' },
      {
        path: 'library/item/:slug',
        data: { entry: 'item' },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: libraryItemResolver },
        loadComponent: () => import('./features/library/library-item.component').then((m) => m.LibraryItemComponent),
      },
      {
        path: 'library/doc/:slug',
        data: { entry: 'doc' },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: libraryItemResolver },
        loadComponent: () => import('./features/library/library-item.component').then((m) => m.LibraryItemComponent),
      },
      {
        path: 'library/:type',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/library/library-list.component').then((m) => m.LibraryListComponent),
      },
      // docs/42 §5.1 — Beneficiaries. The post page re-resolves on a
      // ?preview= change too, not only on a new slug.
      {
        path: 'beneficiaries',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/beneficiaries/beneficiaries-list.component').then((m) => m.BeneficiariesListComponent),
      },
      {
        path: 'beneficiaries/:slug',
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: beneficiaryPostResolver },
        loadComponent: () => import('./features/beneficiaries/beneficiary-post.component').then((m) => m.BeneficiaryPostComponent),
      },
      // «من نحن»: the about page (it used to be only the home #about
      // section) and the vision (API 022's `vision` about items). Both read
      // the /home payload resolved on the parent route.
      {
        path: 'about',
        loadComponent: () => import('./features/about/about.component').then((m) => m.AboutPageComponent),
      },
      {
        path: 'about/vision',
        loadComponent: () => import('./features/about/vision.component').then((m) => m.VisionComponent),
      },
      // 018: the organisational structure, under «من نحن».
      {
        path: 'about/org-structure',
        resolve: { result: orgStructureResolver },
        loadComponent: () => import('./features/about/org-structure.component').then((m) => m.OrgStructureComponent),
      },
      // Doc 46 F1–F3. Licensing sits before both governance routes: as a
      // one-segment path, `governance/:sub` would otherwise capture it.
      {
        path: 'governance/licensing',
        loadComponent: () => import('./features/governance/licensing/licensing.component').then((m) => m.LicensingComponent),
      },
      {
        path: 'contact',
        loadComponent: () => import('./features/contact/contact-page.component').then((m) => m.ContactPageComponent),
      },
      {
        path: 'donate',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/donate/donate.component').then((m) => m.DonateComponent),
      },
      // Doc 52 §3.1: partner pages.
      {
        path: 'partners',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/partners/partners-list.component').then((m) => m.PartnersListComponent),
      },
      {
        path: 'partners/:slug',
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: partnerResolver },
        loadComponent: () => import('./features/partners/partner-detail.component').then((m) => m.PartnerDetailComponent),
      },
      // Doc 50 §2: news as posts.
      {
        path: 'news',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/news/news-list.component').then((m) => m.NewsListComponent),
      },
      {
        path: 'news/:slug',
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: newsPostResolver },
        loadComponent: () => import('./features/news/news-detail.component').then((m) => m.NewsDetailComponent),
      },
      {
        // Doc 50 §7.3.
        path: 'store',
        loadComponent: () => import('./features/store/store.component').then((m) => m.StoreComponent),
      },
      // Doc 50 §3.3: member profiles, before governance/:sub/:id (which would
      // otherwise read the id as a meeting id).
      {
        path: 'governance/board-members/:id',
        data: { memberSub: 'board-members' },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: memberProfileResolver },
        loadComponent: () => import('./features/governance/member-profile.component').then((m) => m.MemberProfileComponent),
      },
      {
        path: 'governance/assembly-members/:id',
        data: { memberSub: 'assembly-members' },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        resolve: { result: memberProfileResolver },
        loadComponent: () => import('./features/governance/member-profile.component').then((m) => m.MemberProfileComponent),
      },
      // Doc 52 §1.4: the General Assembly hub, before governance/:sub (which
      // would otherwise read `general-assembly` as a page slug).
      {
        path: 'governance/general-assembly',
        data: { bodySlug: 'assembly', sub: 'general-assembly' },
        resolve: { result: bodyHubResolver },
        loadComponent: () => import('./features/governance/body-hub.component').then((m) => m.BodyHubComponent),
      },
      {
        path: 'governance/:sub/:id',
        loadComponent: () => import('./features/governance/governance.component').then((m) => m.GovernanceComponent),
      },
      {
        path: 'governance/:sub',
        data: { preload: true }, // perf pass 1.4: idle-preloaded (IdlePreloadingStrategy)
        loadComponent: () => import('./features/governance/governance.component').then((m) => m.GovernanceComponent),
      },
      {
        path: '**',
        loadComponent: () => import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
      },
    ],
  },
  // Reached for anything that doesn't even look like a locale attempt
  // (langSegmentMatcher above) — a genuine top-level 404, not
  // `redirectTo: 'ar'` (plan L4/D9's fix). Same component tree
  // (ShellComponent, so header/footer still render — footer.component.ts's
  // `settings()?.` guards already handle the missing `home` resolve
  // here) and the same NotFoundComponent, which sets a real 404 via
  // RESPONSE_INIT and reads locale/dict from LocaleService directly
  // rather than a route param, so it doesn't need `:lang` to be present.
  // No `langGuard` here deliberately — this route has no `:lang` segment
  // to validate, and redirecting a genuinely bad path to `/ar/<rest>`
  // would just be a second soft-404 instead of a real one.
  {
    path: '**',
    component: ShellComponent,
    children: [{ path: '**', loadComponent: () => import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent) }],
  },
];
