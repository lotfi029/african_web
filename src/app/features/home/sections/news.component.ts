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
 * Doc 50 §2.3: the latest three posts (a lead story and two beside it), each opening its own page
 * (`/:lang/news/:slug`; the old dialog is gone), plus "All news".
 */
@Component({
  selector: 'app-home-news',
  imports: [RouterLink, RevealOnScrollDirective, EmptyStateComponent, NewsCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 class="h2">{{ dict().home.newsT }}</h2>
          </div>
          @if (latest().length) {
            <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'news']">{{ dict().news.all }} <span class="arr">→</span></a>
          }
        </div>
        <!-- Migration 023: the first post is the featured one (or the newest) —
             the lead story; the next two sit beside it. -->
        @if (lead(); as l) {
          <div class="hn-split rv" appRevealOnScroll>
            <div class="hn-lead">
              <app-news-card [item]="l" />
            </div>
            @if (side().length) {
              <div class="hn-side">
                @for (item of side(); track item.id) {
                  <app-news-card [item]="item" />
                }
              </div>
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
  readonly lead = computed(() => this.latest()[0] ?? null);
  readonly side = computed(() => this.latest().slice(1));
}
