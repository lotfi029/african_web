import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { PartnerCardComponent } from './partner-card.component';
import type { Partner, PartnersPage } from '../../core/api-types.public';

const LIMIT = 24;

/**
 * Doc 52 §3.2 — `/:lang/partners`: the page intro (site settings), then
 * every partner shown on the partners page as a card, 24 at a time with
 * "Load more" (the beneficiaries list's pattern).
 */
@Component({
  selector: 'app-partners-list',
  imports: [RouterLink, EmptyStateComponent, PartnerCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs"><a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().partners.title }}</span></nav>
        <h1>{{ dict().partners.title }}</h1>
        <p>{{ dict().partners.lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      @if (intro(); as intro) {
        <div class="prose partners-intro" [innerHTML]="intro"></div>
      }
      @if (loadError(); as message) {
        <app-empty-state [title]="message" />
      } @else if (loading() && !items().length) {
        <p>…</p>
      } @else if (!items().length) {
        <app-empty-state [title]="dict().partners.empty" />
      } @else {
        <div class="pgrid">
          @for (p of items(); track p.id) {
            <app-partner-card [partner]="p" />
          }
        </div>
        @if (total() > items().length) {
          <div class="load-more-wrap">
            <button class="btn btn-ghost" type="button" [disabled]="loading()" (click)="loadMore()">{{ dict().partners.loadMore }}</button>
          </div>
        }
      }
    </div>
  `,
})
export class PartnersListComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly items = signal<Partner[]>([]);
  readonly total = signal(0);
  readonly intro = signal<string | null>(null);
  private page = 1;

  constructor() {
    // Re-fetched per locale: the intro and the names collapse by language.
    effect(() => {
      this.locale();
      untracked(() => this.fetchPage(1, false));
    });
    effect(() => {
      const locale = this.locale();
      const dict = this.dict();
      untracked(() => this.seo.set({ title: `${dict.partners.title} — ${dict.short}`, description: dict.partners.lede, path: '/partners', locale }));
    });
  }

  private fetchPage(page: number, append: boolean): void {
    this.loading.set(true);
    if (!append) this.loadError.set(null);
    this.api
      .get<PartnersPage>('/partners', { page, limit: LIMIT })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.items.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.intro.set(res.intro);
          this.page = page;
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          if (!append) {
            this.items.set([]);
            this.total.set(0);
          }
          this.loadError.set(this.dict().partners.error);
        },
      });
  }

  loadMore(): void {
    this.fetchPage(this.page + 1, true);
  }
}
