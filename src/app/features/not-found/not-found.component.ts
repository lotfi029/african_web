import { ChangeDetectionStrategy, Component, RESPONSE_INIT, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';

/**
 * Every unmatched path within a valid `:lang` segment reaches this via the
 * `**` child route (app.routes.ts) — that part already worked. What didn't:
 * the SSR response for it was a bare HTTP 200, indistinguishable from a
 * real page to a crawler or an uptime check. `RESPONSE_INIT` is Angular's
 * own DI token for this (@angular/ssr provides one mutable object per
 * request and constructs the final Response from it after rendering — see
 * "Accessing Request and Response via DI" in the Angular SSR guide); it is
 * `null` outside SSR (a client-side navigation to a bad URL doesn't have an
 * HTTP response to correct), so every use here is optional-injected.
 */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <h1>{{ dict().notFound }}</h1>
        <p><a class="btn btn-primary sm" [routerLink]="['/', locale()]">{{ dict().nav.home }}</a></p>
      </div>
    </div>
  `,
})
export class NotFoundComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly titleSvc = inject(Title);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  constructor() {
    if (this.responseInit) this.responseInit.status = 404;

    // Title only, not the full SeoService.set(): that also writes a
    // canonical URL and hreflang pair, and there is no correct one to give
    // a page that doesn't exist — fabricating one (e.g. pointing it at
    // home) would be a worse SEO signal than leaving it unset.
    const dict = this.dict();
    this.titleSvc.setTitle(`${dict.notFound} — ${dict.short}`);
  }
}
