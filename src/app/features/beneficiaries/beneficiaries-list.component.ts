import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { FilterPillsComponent, type FilterPill } from '../../shared/ui/filter-pills/filter-pills.component';
import { BeneficiaryCardComponent } from './beneficiary-card.component';
import type { BeneficiaryCard, Language, Paginated } from '../../core/api-types.public';

const LIMIT = 12;

/**
 * docs/42 §5.2 — `/:lang/beneficiaries`: every published post as a card,
 * newest first, 12 at a time with "Load more" (the library list's pattern),
 * and an optional `?itemLang=` filter shown once at least two languages
 * appear among the posts.
 */
@Component({
  selector: 'app-beneficiaries-list',
  imports: [RouterLink, EmptyStateComponent, FilterPillsComponent, BeneficiaryCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs"><a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().bn.title }}</span></nav>
        <h1>{{ dict().bn.title }}</h1>
        <p>{{ dict().bn.lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      @if (langPills().length > 1 || activeLang() !== 'all') {
        <app-filter-pills [pills]="langPills()" [active]="activeLang()" [allLabel]="dict().all" (select)="setLang($event)" />
      }
      @if (loadError(); as message) {
        <app-empty-state [title]="message" />
      } @else if (loading() && !items().length) {
        <p>…</p>
      } @else if (!items().length) {
        <app-empty-state [title]="dict().bn.empty" [body]="dict().bn.emptyP" />
      } @else {
        <div class="bn-grid">
          @for (card of items(); track card.id) {
            <app-bn-card [card]="card" />
          }
        </div>
        @if (total() > items().length) {
          <div class="load-more-wrap">
            <button class="btn btn-ghost" type="button" [disabled]="loading()" (click)="loadMore()">{{ dict().bn.loadMore }}</button>
          </div>
        }
      }
    </div>
  `,
})
export class BeneficiariesListComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly activeLang = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('itemLang') ?? 'all')), { initialValue: 'all' });

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly items = signal<BeneficiaryCard[]>([]);
  readonly total = signal(0);
  private page = 1;

  // Language codes seen on any page, filtered or not — only ever unioned, so
  // choosing a language never hides the other pills (the library's W0-1
  // lesson).
  private readonly seenCodes = signal<ReadonlySet<string>>(new Set());
  private readonly languages = toSignal(this.api.get<Language[]>('/languages').pipe(catchError(() => of([] as Language[]))), { initialValue: [] as Language[] });
  readonly langPills = computed<FilterPill[]>(() => {
    const codes = this.seenCodes();
    const names = new Map(this.languages().map((l) => [l.code, l.nativeName]));
    return [...codes].map((code) => ({ code, label: names.get(code) ?? code }));
  });

  constructor() {
    effect(() => {
      const lang = this.activeLang();
      untracked(() => this.fetchPage(lang, 1, false));
    });
    effect(() => {
      const locale = this.locale();
      const dict = this.dict();
      untracked(() => this.seo.set({ title: `${dict.bn.title} — ${dict.short}`, description: dict.bn.lede, path: '/beneficiaries', locale }));
    });
  }

  private fetchPage(lang: string, page: number, append: boolean): void {
    this.loading.set(true);
    if (!append) this.loadError.set(null);
    this.api
      .get<Paginated<BeneficiaryCard>>('/beneficiaries', { page, limit: LIMIT, itemLang: lang === 'all' ? undefined : lang })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (lang !== this.activeLang()) return; // superseded by a newer filter
          this.items.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.page = page;
          this.loading.set(false);
          this.seenCodes.update((codes) => {
            const next = new Set(codes);
            for (const card of res.data) if (card.languageCode) next.add(card.languageCode);
            return next;
          });
        },
        error: () => {
          if (lang !== this.activeLang()) return;
          this.loading.set(false);
          if (!append) {
            this.items.set([]);
            this.total.set(0);
          }
          this.loadError.set(this.dict().bn.error);
        },
      });
  }

  loadMore(): void {
    this.fetchPage(this.activeLang(), this.page + 1, true);
  }

  setLang(code: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { itemLang: code === 'all' ? null : code }, queryParamsHandling: 'merge' });
  }
}
