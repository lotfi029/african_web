import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { BeneficiaryCardComponent } from '../../beneficiaries/beneficiary-card.component';
import type { BeneficiaryCard } from '../../../core/api-types.public';

/**
 * docs/42 §5.4 — the home page's Beneficiaries teaser, straight from
 * `/home`'s `beneficiaries.latest` (the API picks the 3 newest featured
 * posts, or the 3 newest when none is featured). Renders nothing at all
 * while the list is empty.
 */
@Component({
  selector: 'app-home-beneficiaries',
  imports: [RouterLink, RevealOnScrollDirective, BeneficiaryCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (latest().length) {
      <section id="beneficiaries" class="paper">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <h2 class="h2">{{ dict().bn.teaserT }}</h2>
              <p class="lede">{{ dict().bn.teaserL }}</p>
            </div>
            <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'beneficiaries']">{{ dict().viewAll }} <span class="arr">→</span></a>
          </div>
          <div class="bn-grid rv stagger" appRevealOnScroll>
            @for (card of latest(); track card.id) {
              <app-bn-card [card]="card" />
            }
          </div>
        </div>
      </section>
    }
  `,
})
export class BeneficiariesTeaserComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly latest = input.required<BeneficiaryCard[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
}
