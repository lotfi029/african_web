import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';
import { IconComponent, type IconName } from '../../../shared/ui/icon/icon.component';
import type { Stat } from '../../../core/api-types.public';

/** Stats carry no icon of their own; one per position, in a calm rotation. */
const STAT_ICONS: IconName[] = ['users', 'globe', 'book', 'doc', 'heart', 'chart'];

@Component({
  selector: 'app-home-stats',
  imports: [RevealOnScrollDirective, CountUpDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 class="h2">{{ dict().home.statsT }}</h2>
            <p class="lede">{{ dict().home.statsL }}</p>
          </div>
        </div>
        <div class="hs-stats rv stagger" appRevealOnScroll>
          @for (stat of stats(); track stat.id; let i = $index) {
            <div class="hs-stat">
              <span class="ic" aria-hidden="true"><app-icon [name]="iconAt(i)" /></span>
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

  iconAt(i: number): IconName {
    return STAT_ICONS[i % STAT_ICONS.length];
  }
}
