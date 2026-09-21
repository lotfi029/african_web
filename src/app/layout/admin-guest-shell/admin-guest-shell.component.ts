import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { HeaderComponent } from '../header/header.component';

/**
 * The shared chrome for the four unauthenticated `/admin/*` screens —
 * `login`, `forgot`, `reset/:token`, `accept/:token` (plan P7) — the
 * public header above a centred `.login` box, mirroring what
 * `AdminShellComponent` does for every authenticated screen.
 *
 * **A plain content-projecting component, not a routed parent.** An
 * earlier version of this tried to route through it (a second top-level
 * `path: ''` alongside `AdminShellComponent`'s), which looked correct
 * but broke live: for `/admin` with zero remaining path segments, both
 * `path: ''` siblings trivially match at the parent level, and Angular's
 * router does not reliably backtrack to the second one when the first's
 * children (none of which have an empty path) fail to match — it just
 * activates the first with an empty `<router-outlet>` and stops there,
 * no error, no fallback. Each of the four guest components uses this one
 * directly instead: `<app-admin-guest-shell><div class="box">…</div
 * ></app-admin-guest-shell>`. `admin.routes.ts` is back to its original
 * flat four-top-level-route shape.
 *
 * `ViewEncapsulation.None` + `styleUrl: '../admin-shell/admin.css'` for
 * the same reason `AdminShellComponent` uses it: `.login`/`.box`/`.lg`
 * are rendered through the projected content, which a scoped stylesheet
 * here would never reach. Reusing the *same* physical file (rather than
 * a second copy) means one CSS source for the whole `/admin` surface.
 */
@Component({
  selector: 'app-admin-guest-shell',
  imports: [HeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: '../admin-shell/admin.css',
  template: `
    <app-header />
    <div class="login">
      <ng-content />
    </div>
  `,
})
export class AdminGuestShellComponent {}
