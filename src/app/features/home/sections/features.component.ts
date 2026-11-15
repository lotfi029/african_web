import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ICON_NAMES, IconComponent, type IconName } from '../../../shared/ui/icon/icon.component';
import type { AboutItem } from '../../../core/api-types.public';

// A single generic icon, not a rotating pool (plan C5) — about_items.icon
// is now real (verified live on /home), so the per-item icon comes from
// there. Every seed row has it null today, so every feature currently
// renders this same fallback until the association fills the field in;
// that's the accepted trade for an icon that stops changing meaning when
// an editor reorders the list (the old hash-of-id pool's whole reason for
// existing) — the moment a row sets `icon`, that item shows its own.
const GENERIC_FEATURE_ICON: IconName = 'shield';

// Exported for features.component.spec.ts (plan D12) — a pure function,
// so it's tested directly rather than through a TestBed-instantiated
// component.
export function iconFor(item: AboutItem): IconName {
  return item.icon && ICON_NAMES.has(item.icon as IconName) ? (item.icon as IconName) : GENERIC_FEATURE_ICON;
}

@Component({
  selector: 'app-home-features',
  imports: [RevealOnScrollDirective, IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top">
      <div class="wrap hf-split">
        <div class="hf-head">
          <span class="eyebrow">{{ dict().home.whyT }}</span>
          <h2 class="h2">{{ dict().home.featT }}</h2>
          <p class="lede">{{ dict().home.featL }}</p>
          <a class="hf-go" [routerLink]="['/', locale(), 'governance', 'licensing']">{{ dict().home.govGo }} <span aria-hidden="true">{{ arrow() }}</span></a>
        </div>
        <div class="hf-list rv stagger" appRevealOnScroll>
          @for (f of features(); track f.id) {
            <div class="hf-item">
              <span class="ic" aria-hidden="true"><app-icon [name]="iconFor(f)" /></span>
              <div>
                <h3>{{ f.title }}</h3>
                @if (f.body) {
                  <p>{{ f.body }}</p>
                }
              </div>
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class FeaturesComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly features = input.required<AboutItem[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly iconFor = iconFor;
  readonly arrow = computed(() => (this.locale() === 'ar' ? '←' : '→'));
}
