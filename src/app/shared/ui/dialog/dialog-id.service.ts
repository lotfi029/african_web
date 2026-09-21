import { Injectable } from '@angular/core';

/**
 * Replaces dialog.component.ts's old `let nextDialogId = 0` module-level
 * counter (plan D5). Module-level mutable state in the SSR bundle is
 * per-*process*, not per-request: on the server it kept incrementing
 * across every request that process ever handled, so the server could
 * render `dialog-heading-431` for a dialog the client — starting fresh at
 * 0 on every page load — renders as `dialog-heading-0`. That's a
 * guaranteed `id`/`aria-labelledby` mismatch between SSR HTML and
 * hydration on every single dialog.
 *
 * A root-provided, `@Injectable`-scoped counter fixes it structurally:
 * Angular's SSR builds a fresh root injector per request (the same
 * property that already makes LocaleService safe across requests — see
 * lang.guard.ts), so this counter also starts at 0 on every server
 * render, in step with the client's own fresh start on every page load.
 */
@Injectable({ providedIn: 'root' })
export class DialogIdService {
  private next = 0;

  nextId(): string {
    return `dialog-heading-${this.next++}`;
  }
}
