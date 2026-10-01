import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { formatDate } from '../../../core/format';
import { thumbFor } from '../../../core/thumb';
import type { NewsItem } from '../../../core/api-types.public';
import { ImgComponent } from '../img/img.component';

/**
 * Doc 50 §2.2: one news post as a card — cover (16:9, or the fallback
 * tile), date, title (2 lines) and excerpt (3 lines). The whole card is a
 * single link to `/:lang/news/:slug`, with nothing interactive nested in
 * it. `preview` renders it without a link (the admin editor's live card).
 */
@Component({
  selector: 'app-news-card',
  imports: [NgTemplateOutlet, RouterLink, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (preview()) {
      <div class="ncard">
        <ng-container *ngTemplateOutlet="body" />
      </div>
    } @else {
      <a class="ncard" [routerLink]="['/', locale(), 'news', item().slug]">
        <ng-container *ngTemplateOutlet="body" />
      </a>
    }
    <ng-template #body>
      <span class="pic">
        <app-img [publicId]="cover()?.publicId" [alt]="cover()?.alt ?? ''" [width]="cover()?.widthPx ?? null" [height]="cover()?.heightPx ?? null" sizes="(min-width: 1000px) 33vw, (min-width: 760px) 50vw, 100vw" kind="news" />
      </span>
      <span class="bd">
        <time [attr.datetime]="item().publishedOn">{{ date() }}</time>
        <h3>{{ item().title }}</h3>
        @if (item().excerpt) {
          <span class="ex">{{ item().excerpt }}</span>
        }
      </span>
    </ng-template>
  `,
})
export class NewsCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly item = input.required<Pick<NewsItem, 'slug' | 'title' | 'excerpt' | 'publishedOn' | 'coverAsset'>>();
  readonly preview = input(false);
  readonly locale = this.localeSvc.locale;
  readonly cover = computed(() => thumbFor(this.item()));
  readonly date = computed(() => formatDate(this.item().publishedOn, this.locale()));
}
