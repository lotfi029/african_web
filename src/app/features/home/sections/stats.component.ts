import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';
import type { Stat } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-stats',
  imports: [RevealOnScrollDirective, CountUpDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="stats">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().nav.home }}</span>
            <h2 class="h2">{{ dict().home.statsT }}</h2>
          </div>
        </div>
        <div class="stats rv stagger" appRevealOnScroll>
          @for (stat of stats(); track stat.id) {
            <div>
              <span class="n" [appCountUp]="stat.value"></span>
              <span class="l">{{ stat.label }}</span>
              @if (stat.sub) {
                <span class="s">{{ stat.sub }}</span>
              }
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class StatsComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly stats = input.required<Stat[]>();
  readonly dict = this.localeSvc.dict;
}
