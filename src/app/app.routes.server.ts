import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // The admin dashboard (plan B0) is lazy-loaded routes inside this same
  // Angular project, not a separate build — `angular.json` has exactly one
  // `projects` entry. This entry is what keeps it client-only: without it,
  // the `**` entry below would make Angular try to server-render `/admin`
  // too, which is wrong for an authenticated, session-cookie-gated route
  // tree with nothing to prerender.
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
