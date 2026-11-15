import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { RouterLink } from '@angular/router';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import type { AboutItem } from '../../../core/api-types.public';

/**
 * «من نحن» on the home page: a teal band with the vision's headline as a
 * quote (falling back to the first mission) and the values beside it. The
 * full story lives at /about; the vision page (/about/vision) is linked from
 * here and from /about only — it is not in the nav.
 */
@Component({
  selector: 'app-home-about',
  imports: [RevealOnScrollDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ha-band">
      <div class="wrap ha-grid rv" appRevealOnScroll>
        <div>
          <span class="ha-kick">{{ dict().home.aboutT }} · {{ quoteIsVision() ? dict().home.visionT : dict().aboutKinds.mission }}</span>
          @if (quote(); as q) {
            <blockquote class="ha-quote">
              <p>«{{ q.title }}»</p>
              @if (q.body) {
                <span>{{ q.body }}</span>
              }
            </blockquote>
          }
          <div class="ha-cta">
            <a class="btn btn-sand" [routerLink]="['/', locale(), 'about']">{{ dict().home.aboutGo }}</a>
            @if (visions().length) {
              <a class="btn ha-ghost" [routerLink]="['/', locale(), 'about', 'vision']">{{ dict().home.visionGo }}</a>
            }
          </div>
        </div>
        @if (values().length) {
          <div class="ha-vals">
            <h3>{{ dict().home.valuesT }}</h3>
            <ul>
              @for (v of values(); track v.id) {
                <li>{{ v.title }}</li>
              }
            </ul>
          </div>
        }
      </div>
    </section>
  `,
})
export class AboutComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly visions = input<AboutItem[]>([]);
  readonly missions = input.required<AboutItem[]>();
  readonly values = input.required<AboutItem[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly quoteIsVision = computed(() => this.visions().length > 0);
  readonly quote = computed(() => this.visions()[0] ?? this.missions()[0] ?? null);
}
