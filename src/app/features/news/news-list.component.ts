import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { NewsCardComponent } from '../../shared/ui/news-card/news-card.component';
import type { NewsItem, Paginated } from '../../core/api-types.public';
import { NEWS_PAGE_SIZE, newsListPath, pageList, parsePage } from './news-pages';

type ListState = { status: 'loading'; page: number } | { status: 'error'; page: number } | { status: 'ok'; page: number; res: Paginated<NewsItem> };

/**
 * Doc 50 §2.4 — `/:lang/news`: every published post as a card, 12 a page.
 * Pages are real links (`?page=N`) a crawler follows, with rel=prev/next;
 * an unparseable or out-of-range page lands on page 1.
 */
@Component({
  selector: 'app-news-list',
  imports: [RouterLink, EmptyStateComponent, NewsCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs"><a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().news.title }}</span></nav>
        <h1>{{ dict().news.title }}</h1>
        <p>{{ dict().news.lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      @switch (state().status) {
        @case ('loading') {
          <p>…</p>
        }
        @case ('error') {
          <app-empty-state [title]="dict().news.error" />
        }
        @default {
          @if (items().length) {
            <div class="news-grid">
              @for (item of items(); track item.id) {
                <app-news-card [item]="item" />
              }
            </div>
            @if (pages() > 1) {
              <nav class="news-pager" [attr.aria-label]="dict().news.pages">
                @if (page() > 1) {
                  <a [routerLink]="listLink" [queryParams]="qp(page() - 1)" rel="prev">‹ {{ dict().news.prevPage }}</a>
                } @else {
                  <span class="off" aria-hidden="true">‹ {{ dict().news.prevPage }}</span>
                }
                @for (n of pageLinks(); track $index) {
                  @if (n === null) {
                    <span class="gap" aria-hidden="true">…</span>
                  } @else if (n === page()) {
                    <span aria-current="page" [attr.aria-label]="pageLabel(n)">{{ n }}</span>
                  } @else {
                    <a [routerLink]="listLink" [queryParams]="qp(n)" [attr.aria-label]="pageLabel(n)">{{ n }}</a>
                  }
                }
                @if (page() < pages()) {
                  <a [routerLink]="listLink" [queryParams]="qp(page() + 1)" rel="next">{{ dict().news.nextPage }} ›</a>
                } @else {
                  <span class="off" aria-hidden="true">{{ dict().news.nextPage }} ›</span>
                }
              </nav>
            }
          } @else {
            <app-empty-state [title]="dict().news.empty" [body]="dict().news.emptyP" />
          }
        }
      }
    </div>
  `,
})
export class NewsListComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly localeSvc = inject(LocaleService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly listLink = ['/', this.locale(), 'news'];

  readonly state = toSignal(
    this.route.queryParamMap.pipe(
      map((q) => parsePage(q.get('page'))),
      switchMap((page) =>
        this.api.get<Paginated<NewsItem>>('/news', { page, limit: NEWS_PAGE_SIZE }).pipe(
          map((res): ListState => ({ status: 'ok', page, res })),
          catchError(() => of<ListState>({ status: 'error', page })),
          startWith<ListState>({ status: 'loading', page }),
        ),
      ),
    ),
    { initialValue: { status: 'loading', page: 1 } as ListState },
  );

  readonly page = computed(() => this.state().page);
  readonly items = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.res.data : [];
  });
  readonly pages = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? Math.max(1, Math.ceil(s.res.total / NEWS_PAGE_SIZE)) : 1;
  });
  readonly pageLinks = computed(() => pageList(this.page(), this.pages()));

  constructor() {
    effect(() => {
      const s = this.state();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (s.status !== 'ok') return;
        const pages = this.pages();
        // Past the last page (or a page of a list that has since shrunk):
        // page 1, not an empty grid. Only on the client — the SSR render of
        // such a URL still answers with page 1's canonical below.
        if (s.page > pages && this.isBrowser) {
          void this.router.navigate(this.listLink, { replaceUrl: true });
          return;
        }
        const page = Math.min(s.page, pages);
        this.seo.set({
          title: page > 1 ? `${dict.news.title} — ${dict.news.page.replace('{n}', String(page))} — ${dict.short}` : `${dict.news.title} — ${dict.short}`,
          description: dict.news.lede,
          path: newsListPath(s.page > pages ? 1 : page),
          locale,
          prev: page > 1 ? newsListPath(page - 1) : null,
          next: page < pages ? newsListPath(page + 1) : null,
        });
      });
    });
  }

  qp(n: number): Record<string, number | null> {
    return { page: n > 1 ? n : null };
  }

  pageLabel(n: number): string {
    return this.dict().news.page.replace('{n}', String(n));
  }
}
