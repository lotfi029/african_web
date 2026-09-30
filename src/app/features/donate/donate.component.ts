import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import type { HomePayload } from '../../core/api-types.public';
import { ProductGridComponent } from '../../shared/ui/product-grid/product-grid.component';

/**
 * Doc 46 F3: `/:lang/donate` — ta3lom.sa's page head, then darafrica's
 * donation products (no donate button while `features.donations` is off),
 * the admin-written "how to donate" note (sanitised HTML from the API) and a
 * contact line. With nothing to show it is the page head only, as on
 * ta3lom.sa.
 */
@Component({
  selector: 'app-donate',
  imports: [RouterLink, ProductGridComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ d().title }}</span>
        </nav>
        <h1>{{ d().title }}</h1>
        <p>{{ d().lede }}</p>
      </div>
    </div>
    @if (products().length || note()) {
      <div class="wrap wrap-pad donate-body">
        @if (products().length) {
          <section aria-labelledby="dn-prod-t">
            <h2 id="dn-prod-t" class="h2 h2-compact">{{ d().productsT }}</h2>
            <app-product-grid [products]="products()" [donationsEnabled]="donationsEnabled()" />
          </section>
        }
        @if (note(); as html) {
          <section class="donate-how" aria-labelledby="dn-how-t">
            <h2 id="dn-how-t" class="h2 h2-compact">{{ d().howT }}</h2>
            <div class="prose" [innerHTML]="html"></div>
          </section>
        }
        <p class="donate-ask">
          {{ d().askT }} — <a [routerLink]="['/', locale(), 'contact']">{{ d().askLink }}</a>
        </p>
      </div>
    }
  `,
  styles: `
    .donate-body {
      display: grid;
      gap: 40px;
    }
    /* Not the page-level section padding: these are blocks inside one section of content. */
    .donate-body section {
      padding: 0;
    }
    .donate-ask {
      margin: 0;
      color: var(--text-2);
    }
    .donate-ask a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--accent);
      font-weight: 600;
    }
  `,
})
export class DonateComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly d = computed(() => this.dict().donatePage);

  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly products = computed(() => this.home()?.products ?? []);
  readonly donationsEnabled = computed(() => this.home()?.features.donations === true);
  /** Already sanitised HTML from the API (rendered from the admin's Markdown). */
  readonly note = computed(() => this.home()?.settings.donateNote?.trim() || null);

  constructor() {
    effect(() => {
      const l = this.locale();
      untracked(() => this.seo.set({ title: `${this.d().title} — ${this.dict().short}`, description: this.d().lede, path: '/donate', locale: l }));
    });
  }
}
