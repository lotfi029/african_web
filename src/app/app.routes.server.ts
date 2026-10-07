import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // The admin dashboard (plan B0) is lazy-loaded routes inside this same
  // Angular project, not a separate build — `angular.json` has exactly one
  // `projects` entry. This entry is what keeps it client-only: without it,
  // the `**` entry below would make Angular try to server-render `/admin`
  // too, which is wrong for an authenticated, session-cookie-gated route
  // tree with nothing to prerender.
  { path: 'admin/**', renderMode: RenderMode.Client },
  // Doc 50: dynamic pages, rendered per request (never prerendered).
  { path: ':lang/news', renderMode: RenderMode.Server },
  { path: ':lang/news/:slug', renderMode: RenderMode.Server },
  { path: ':lang/governance/board-members/:id', renderMode: RenderMode.Server },
  { path: ':lang/governance/assembly-members/:id', renderMode: RenderMode.Server },
  { path: ':lang/governance/general-assembly', renderMode: RenderMode.Server },
  { path: ':lang/store', renderMode: RenderMode.Server },
  // Doc 52 §3.1.
  { path: ':lang/partners', renderMode: RenderMode.Server },
  { path: ':lang/partners/:slug', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Server },
];
