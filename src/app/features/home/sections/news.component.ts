import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { NewsCardComponent } from '../../../shared/ui/news-card/news-card.component';
import type { NewsItem } from '../../../core/api-types.public';

/** Doc 50 §2.3: how many posts the home page shows. */
export const HOME_NEWS_COUNT = 3;

/**
 * Doc 50 §2.3: the latest three posts as cards, each opening its own page
 * (`/:lang/news/:slug`; the old dialog is gone), plus "All news".
 */
@Component({
  selector: 'app-home-news',
  imports: [RouterLink, RevealOnScrollDirective, EmptyStateComponent, NewsCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="news">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 class="h2">{{ dict().home.newsT }}</h2>
          </div>
          @if (latest().length) {
            <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'news']">{{ dict().news.all }} <span class="arr">→</span></a>
          }
        </div>
        @if (latest().length) {
          <div class="news-grid rv stagger" appRevealOnScroll>
            @for (item of latest(); track item.id) {
              <app-news-card [item]="item" />
            }
          </div>
        } @else {
          <app-empty-state [title]="dict().home.newsEmpty" [body]="dict().home.newsEmptyP" />
        }
      </div>
    </section>
  `,
})
export class NewsComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly news = input.required<NewsItem[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly latest = computed(() => this.news().slice(0, HOME_NEWS_COUNT));
}
