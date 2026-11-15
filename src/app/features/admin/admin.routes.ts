import { Routes } from '@angular/router';
import { adminAuthGuard, adminGuestGuard, adminPasswordChangeGuard } from './admin-auth.guard';

/** Doc 52 §1.6: document category slug → its admin menu key (admin-nav-data.ts). */
export const DOC_SCREENS = [
  ['plans', 'plans'],
  ['strategic-plans', 'strategicPlans'],
  ['financial-reports', 'financialReports'],
  ['reports', 'reports'],
  ['policies', 'policies'],
  ['regulations', 'regulations'],
  ['committees', 'committees'],
  ['governance', 'govdocs'],
] as const;

/**
 * The admin dashboard's own route tree, lazy-loaded from `app.routes.ts`
 * at `/admin` (plan B0/B1).
 *
 * `login`/`forgot`/`reset/:token`/`accept/:token` are the only routes
 * with no `:lang` segment analogue and no auth requirement —
 * `adminGuestGuard` bounces an already-signed-in visitor straight to the
 * dashboard rather than showing the form again.
 *
 * Everything else is a child of the `''` route below, which mounts
 * `AdminShellComponent` (plan B2: side nav, topbar, `<router-outlet>`) and
 * carries `adminAuthGuard` once — a guard on a parent route is checked
 * before any of its children can activate, so this single placement
 * covers every screen without repeating it 20+ times. It's convenience
 * only regardless (FR-A-06); the real enforcement is server-side on every
 * one of these calls.
 *
 * The index screen (`overview.component.ts`, plan B6) replaces
 * `admin-placeholder.component.ts` once `GET /admin/overview` is wired up;
 * B4-B8 add one child route per screen here as each is built.
 *
 * The four guest routes each render `AdminGuestShellComponent` themselves
 * (plan P7 — public header + `.login` chrome), via composition
 * (`<app-admin-guest-shell><div class="box">…</div></app-admin-guest-shell>`
 * in each component's own template), not by nesting them under it as a
 * routed parent. A routed parent looked cleaner but broke live: a second
 * top-level `path: ''` alongside the authenticated shell's below is
 * ambiguous for `/admin` itself (zero remaining segments matches both
 * trivially, and the router doesn't reliably fall through to the second
 * one when the first's children — none with an empty path — fail to
 * match). See `admin-guest-shell.component.ts`'s doc comment.
 */

export const ADMIN_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'forgot',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./forgot-password/forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset/:token',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./reset-password/reset-password.component').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'accept/:token',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./accept-invite/accept-invite.component').then((m) => m.AcceptInviteComponent),
  },
  {
    path: '',
    canActivate: [adminAuthGuard],
    canActivateChild: [adminPasswordChangeGuard],
    loadComponent: () => import('../../layout/admin-shell/admin-shell.component').then((m) => m.AdminShellComponent),
    children: [
      { path: '', loadComponent: () => import('./overview/overview.component').then((m) => m.AdminOverviewComponent) },
      { path: 'account/sessions', loadComponent: () => import('./account/sessions.component').then((m) => m.SessionsComponent) },
      { path: 'account/password', loadComponent: () => import('./account/change-password.component').then((m) => m.ChangePasswordComponent) },
      // Plan B4 — the ~14 configs / ~18 screens, one thin route per
      // menu entry, all built on B3's kernel.
      {
        path: 'hero',
        data: { section: 'hero' },
        loadComponent: () => import('./settings/settings-form.component').then((m) => m.AdminSettingsFormComponent),
      },
      {
        path: 'settings',
        data: { section: 'general' },
        loadComponent: () => import('./settings/settings-form.component').then((m) => m.AdminSettingsFormComponent),
      },
      { path: 'gate', loadComponent: () => import('./settings/gate.component').then((m) => m.AdminGateComponent) },
      { path: 'media', loadComponent: () => import('./media/media-library.component').then((m) => m.AdminMediaLibraryComponent) },
      { path: 'submissions', loadComponent: () => import('./submissions/submissions.component').then((m) => m.AdminSubmissionsComponent) },
      { path: 'audit', loadComponent: () => import('./audit/audit.component').then((m) => m.AdminAuditComponent) },
      { path: 'users', loadComponent: () => import('./users/users.component').then((m) => m.AdminUsersComponent) },
      { path: 'ops/mail-settings', loadComponent: () => import('./ops/mail-settings.component').then((m) => m.AdminMailSettingsComponent) },
      { path: 'ops/mail-templates', loadComponent: () => import('./ops/mail-templates.component').then((m) => m.AdminMailTemplatesComponent) },
      { path: 'ops/mail-log', loadComponent: () => import('./ops/mail-log.component').then((m) => m.AdminMailLogComponent) },
      { path: 'ops/cache', loadComponent: () => import('./ops/cache.component').then((m) => m.AdminCacheComponent) },
      { path: 'partners', loadComponent: () => import('./home/partners.component').then((m) => m.AdminPartnersComponent) },
      { path: 'stats', loadComponent: () => import('./home/stats.component').then((m) => m.AdminStatsComponent) },
      { path: 'news', loadComponent: () => import('./home/news.component').then((m) => m.AdminNewsComponent) },
      { path: 'beneficiaries', loadComponent: () => import('./beneficiaries/beneficiaries.component').then((m) => m.AdminBeneficiariesComponent) },
      // Doc 46 F4.
      { path: 'org-chart', loadComponent: () => import('./org-chart/org-chart-admin.component').then((m) => m.AdminOrgChartComponent) },
      { path: 'licences', loadComponent: () => import('./licences/licences.component').then((m) => m.AdminLicencesComponent) },
      { path: 'products', loadComponent: () => import('./home/products.component').then((m) => m.AdminProductsComponent) },
      { path: 'contact', loadComponent: () => import('./home/contact.component').then((m) => m.AdminContactComponent) },
      { path: 'about', loadComponent: () => import('./home/about.component').then((m) => m.AdminAboutComponent) },
      { path: 'features', loadComponent: () => import('./home/features.component').then((m) => m.AdminFeaturesComponent) },
      { path: 'library/audios', data: { libraryType: 'audio' }, loadComponent: () => import('./library/library-screen.component').then((m) => m.AdminLibraryScreenComponent) },
      { path: 'library/videos', data: { libraryType: 'video' }, loadComponent: () => import('./library/library-screen.component').then((m) => m.AdminLibraryScreenComponent) },
      { path: 'library/podcasts', data: { libraryType: 'podcast' }, loadComponent: () => import('./library/library-screen.component').then((m) => m.AdminLibraryScreenComponent) },
      { path: 'library/images', data: { libraryType: 'image' }, loadComponent: () => import('./library/library-screen.component').then((m) => m.AdminLibraryScreenComponent) },
      // API 021: «الكتب» / «الملفات».
      { path: 'library/books', data: { docType: 'book' }, loadComponent: () => import('./library/library-documents-screen.component').then((m) => m.AdminLibraryDocumentsScreenComponent) },
      { path: 'library/files', data: { docType: 'file' }, loadComponent: () => import('./library/library-documents-screen.component').then((m) => m.AdminLibraryDocumentsScreenComponent) },
      { path: 'governance/members', loadComponent: () => import('./governance/members.component').then((m) => m.AdminMembersComponent) },
      { path: 'governance/meetings', loadComponent: () => import('./governance/meetings.component').then((m) => m.AdminMeetingsComponent) },
      // Doc 52 §1.6: the General Assembly's hub page.
      { path: 'governance/assembly', loadComponent: () => import('./governance/body.component').then((m) => m.AdminBodyComponent) },
      // Doc 52 §1.6: one screen per document category, all on the same
      // component; the old plans/reports/govdocs URLs redirect (D8).
      ...DOC_SCREENS.map(([slug, menuKey]) => ({
        path: `governance/docs/${slug}`,
        data: { menuKey, mode: 'single', slug },
        loadComponent: () => import('./governance/documents-screen.component').then((m) => m.AdminDocumentsScreenComponent),
      })),
      // Every category on one screen, one panel each — where the overview's
      // documents tile and the media library's "used by" link land.
      {
        path: 'governance/docs',
        data: { menuKey: 'allDocs', mode: 'rest', excludeSlugs: [] },
        loadComponent: () => import('./governance/documents-screen.component').then((m) => m.AdminDocumentsScreenComponent),
      },
      { path: 'governance/plans', redirectTo: 'governance/docs/plans' },
      { path: 'governance/reports', redirectTo: 'governance/docs/reports' },
      { path: 'governance/govdocs', redirectTo: 'governance/docs/governance' },
    ],
  },
];
