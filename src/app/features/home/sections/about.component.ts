import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { RouterLink } from '@angular/router';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import type { AboutItem } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-about',
  imports: [RevealOnScrollDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().nav.about }}</span>
            <h2 class="h2">{{ dict().home.aboutT }}</h2>
          </div>
          <!-- The full, redesigned page lives at /about; this section stays as its teaser. -->
          <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'about']">{{ dict().home.aboutMore }} <span class="arr">→</span></a>
        </div>
        <div class="rv rv-narrow" appRevealOnScroll>
          @if (goals().length) {
            <div class="about-block">
              <h3>{{ dict().aboutKinds.goal }}</h3>
              @for (g of goals(); track g.id) {
                <p><b>{{ g.title }}</b>@if (g.body) { {{ g.body }} }</p>
              }
            </div>
          }
          @if (missions().length) {
            <div class="about-block">
              <h3>{{ dict().aboutKinds.mission }}</h3>
              @for (m of missions(); track m.id) {
                <p><b>{{ m.title }}</b>@if (m.body) { {{ m.body }} }</p>
              }
            </div>
          }
          <div class="about-block">
            <h3>{{ dict().aboutKinds.value }}</h3>
            <div class="vals">
              @for (v of values(); track v.id) {
                <span>{{ v.title }}</span>
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AboutComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly goals = input.required<AboutItem[]>();
  readonly missions = input.required<AboutItem[]>();
  readonly values = input.required<AboutItem[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
}
