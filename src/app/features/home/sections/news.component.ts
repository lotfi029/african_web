import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { formatDate as formatDateFor } from '../../../core/format';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import type { NewsItem } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-news',
  imports: [RevealOnScrollDirective, EmptyStateComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="news">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().nav.home }}</span>
            <h2 class="h2">{{ dict().home.newsT }}</h2>
          </div>
        </div>
        @if (news().length) {
          <div class="list rv stagger" appRevealOnScroll>
            @for (item of news(); track item.id) {
              <button type="button" (click)="opened.set(item)">
                <span class="t">{{ item.title }}</span>
                <span class="meta">{{ formatDate(item.publishedOn) }}</span>
                @if (item.excerpt) {
                  <span class="d">{{ item.excerpt }}</span>
                }
              </button>
            }
          </div>
        } @else {
          <app-empty-state [title]="dict().home.newsEmpty" [body]="dict().home.newsEmptyP" />
        }
      </div>
    </section>

    <app-dialog [open]="!!opened()" [heading]="opened()?.title ?? ''" (close)="opened.set(null)">
      @if (opened(); as item) {
        <p class="meta-sm">{{ formatDate(item.publishedOn) }}</p>
        @if (item.body) {
          <div class="prose" [innerHTML]="item.body"></div>
        } @else if (item.excerpt) {
          <p>{{ item.excerpt }}</p>
        }
      }
    </app-dialog>
  `,
})
export class NewsComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly news = input.required<NewsItem[]>();
  readonly dict = this.localeSvc.dict;
  readonly opened = signal<NewsItem | null>(null);
  // A1: bound to the current locale so the template's plain `formatDate(...)`
  // calls read Arabic month names (Latin digits, `ar-u-nu-latn`) on `/ar`
  // instead of always English.
  readonly formatDate = (iso: string | null | undefined) => formatDateFor(iso, this.localeSvc.locale());
}
