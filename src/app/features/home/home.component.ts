import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { messageFor } from '../../core/error-messages';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { HeroComponent } from './sections/hero.component';
import { LanguageStripComponent } from './sections/language-strip.component';
import { StatsComponent } from './sections/stats.component';
import { LibraryTeaserComponent } from './sections/library-teaser.component';
import { NewsComponent } from './sections/news.component';
import { BeneficiariesTeaserComponent } from './sections/beneficiaries-teaser.component';
import { ProductsComponent } from './sections/products.component';
import { AboutComponent } from './sections/about.component';
import { FeaturesComponent } from './sections/features.component';
import { PartnersComponent } from './sections/partners.component';
import { ContactComponent } from './sections/contact.component';
import type { HomePayload } from '../../core/api-types.public';

@Component({
  selector: 'app-home',
  imports: [
    EmptyStateComponent,
    HeroComponent,
    LanguageStripComponent,
    StatsComponent,
    LibraryTeaserComponent,
    NewsComponent,
    BeneficiariesTeaserComponent,
    ProductsComponent,
    AboutComponent,
    FeaturesComponent,
    PartnersComponent,
    ContactComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (payload(); as p) {
      <app-home-hero [settings]="p.settings" [languageCount]="p.languages.length" [libraryTotal]="libraryTotal(p)" [governance]="p.governance" />
      <app-home-language-strip [languages]="p.languages" />
      <app-home-stats [stats]="p.stats" />
      <app-home-library-teaser [counts]="p.library.counts" [latest]="p.library.latest" />
      <app-home-news [news]="p.news" />
      <app-home-beneficiaries [latest]="p.beneficiaries.latest" />
      <app-home-products [products]="p.products" [donationsEnabled]="p.features.donations" />
      <app-home-about [goals]="p.aboutItems.goal" [missions]="p.aboutItems.mission" [values]="p.aboutItems.value" />
      <app-home-features [features]="p.aboutItems.feature" />
      <app-home-partners [partners]="p.partners" [meta]="p.partnersMeta" />
      <app-home-contact [channels]="p.channels" />
    } @else if (payload() === null) {
      <div class="wrap state-pad">
        <app-empty-state [title]="loadErrorMessage()" />
      </div>
    }
  `,
})
export class HomeComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);

  // Resolved on the parent `:lang` route now (plan W2-3), not on this
  // page's own route — visible here via `paramsInheritanceStrategy: 'always'`
  // (app.config.ts). Same data, same 'home' key as footer.component.ts and
  // gate.component.ts now read; only one /home fetch happens per shell
  // activation instead of every consumer fetching it independently.
  readonly payload = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  // The resolver already normalises any `/home` failure to `null` before
  // navigation completes (plan W0-2), so there is no live ApiError here to
  // read a specific `uiMessage` from — reuse the interceptor's own generic
  // fallback copy instead of duplicating it.
  readonly loadErrorMessage = () => messageFor(undefined, this.localeSvc.locale());

  libraryTotal(p: HomePayload): number {
    return Object.values(p.library.counts).reduce((a, b) => a + b, 0);
  }

  constructor() {
    const dict = this.localeSvc.dict();
    this.seo.set({
      title: dict.full,
      description: dict.home.libL,
      path: '',
      locale: this.localeSvc.locale(),
    });
  }
}
