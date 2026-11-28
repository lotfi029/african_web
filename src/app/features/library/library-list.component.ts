import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { LIBRARY_SECTIONS, LIBRARY_TYPE_BY_SLUG, isLibraryDocumentSlug, isLibrarySection, type LibrarySection } from '../../core/nav-data';
import type { ApiError } from '../../core/interceptors/error.interceptor';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { LibraryCardComponent } from '../../shared/ui/library-card/library-card.component';
import type { DurationBucket, HomePayload, Language, LibraryDocument, LibraryFeedRow, LibraryItem, LibrarySort, Paginated } from '../../core/api-types.public';

const LIMIT = 24;
const MIN_SEARCH = 3;
const DURATIONS: readonly DurationBucket[] = ['short', 'medium', 'long'];
const SORTS: readonly LibrarySort[] = ['editor', 'newest', 'title'];
/** The sections whose items have a length (the duration filter applies). */
const TIMED: ReadonlySet<LibrarySection> = new Set<LibrarySection>(['all', 'audios', 'videos', 'podcasts']);

/** Everything a list request depends on — also the key that drops superseded responses. */
interface Query {
  section: LibrarySection;
  itemLang: string | null;
  q: string | null;
  sort: LibrarySort;
  dur: DurationBucket[];
}

const keyOf = (q: Query) => JSON.stringify(q);

/**
 * Library redesign, option D (cards) — `/:lang/library/:section`, where the
 * section is `all` or one of the six types. A dark header with search and
 * the section tabs (A), a filter panel beside the results (C: language with
 * counts, length, sort), one card design for every type, and "load more".
 *
 * Every filter lives in the URL (`?itemLang=&q=&sort=&dur=`), so a filtered
 * view can be shared and a language chip anywhere on the site can open
 * `/library/all?itemLang=xx` (targetFor, core/nav-data.ts). Audio and podcast
 * cards play in the site-wide player (layout/mini-player).
 *
 * The component is reused across sections and query changes (it is not
 * destroyed), so each response is checked against the query it was sent for
 * and dropped if the visitor has moved on (plan B3/H3).
 */
@Component({
  selector: 'app-library-list',
  imports: [RouterLink, EmptyStateComponent, LibraryCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* .lh and .lr are <section>s: the site's global section padding is reset here. */
    .lh { background: var(--teal-900); color: #fff; padding: 0; }
    .lh-in { max-width: 1200px; margin: 0 auto; padding: 34px 20px 0; }
    .lh .crumbs, .lh .crumbs a { color: #c9d3d2; }
    .lh .crumbs a:hover { color: #fff; }
    .lh-top { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; margin-top: 6px; }
    .lh-top > div { flex: 1 1 340px; }
    .lh h1 { color: #fff; margin: 0 0 6px; font-size: clamp(1.8rem, 4vw, 2.3rem); }
    .lh p { margin: 0; color: #d9e2e1; line-height: 1.8; max-width: 620px; }
    .lh-lang { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; min-height: 44px; padding: 0 6px 0 14px; border-radius: 999px; border: 0; background: rgba(255, 255, 255, 0.12); color: #fff; font: inherit; font-size: 0.9rem; cursor: pointer; }
    .lh-lang span { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 255, 255, 0.16); }
    .lh-search { flex: 1 1 400px; max-width: 560px; display: flex; gap: 8px; }
    .lh-search input { flex: 1; min-width: 0; height: 52px; border: 0; border-radius: 14px; padding: 0 16px; font: inherit; font-size: 1rem; background: #fff; color: #1e2a29; }
    .lh-search input:focus-visible { outline: 3px solid var(--sand); outline-offset: 2px; }
    .lh-search button { height: 52px; padding: 0 22px; border: 0; border-radius: 14px; background: var(--sand); color: var(--teal-900); font: inherit; font-weight: 700; cursor: pointer; }
    .lh-hint { margin: 8px 0 0; font-size: 0.85rem; color: var(--sand); }
    .lh-tabs { display: flex; gap: 4px; margin-top: 24px; overflow-x: auto; scrollbar-width: thin; }
    .lh-tabs a { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 18px; border-radius: 14px 14px 0 0; color: #d9e2e1; text-decoration: none; white-space: nowrap; }
    .lh-tabs a:hover { color: #fff; }
    .lh-tabs a small { font-size: 0.75rem; color: var(--sand); }
    .lh-tabs a.on { background: var(--bg); color: var(--heading); font-weight: 700; }
    .lh-tabs a.on small { color: var(--accent); background: var(--accent-bg); border-radius: 999px; padding: 1px 8px; }
    .lb { max-width: 1200px; margin: 0 auto; padding: 26px 20px 64px; display: flex; gap: 26px; flex-wrap: wrap; align-items: flex-start; }
    .lf-toggle { display: none; }
    .lf { flex: 1 1 240px; max-width: 270px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r2); padding: 18px; display: flex; flex-direction: column; gap: 20px; }
    .lf fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .lf legend, .lf .lf-l { font-weight: 700; color: var(--heading); margin-bottom: 6px; padding: 0; }
    .lf label.opt { display: flex; align-items: center; gap: 10px; min-height: 36px; font-size: 0.95rem; cursor: pointer; }
    .lf label.opt input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
    .lf label.opt span { flex: 1; }
    .lf label.opt small { color: var(--muted); font-size: 0.8rem; }
    .lf-note { font-size: 0.8rem; color: var(--muted); margin: 2px 0 0; }
    .lf select { height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 10px; font: inherit; background: var(--surface); color: var(--text); }
    .lf-clear { min-height: 44px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--text-2); font: inherit; cursor: pointer; }
    .lr { flex: 999 1 560px; min-width: 0; padding: 0; }
    .lr-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; font-size: 0.92rem; color: var(--text-2); }
    .lr-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 4px 0 12px; border-radius: 999px; background: var(--accent-bg); color: var(--accent); font-weight: 600; font-size: 0.85rem; }
    .lr-chip button { width: 26px; height: 26px; border: 0; border-radius: 50%; background: var(--surface); color: var(--accent); cursor: pointer; font: inherit; }
    .lr-grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
    .lr-grid.books { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }
    .lr-more { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 26px; font-size: 0.85rem; color: var(--muted); }
    .lr-skel { height: 280px; border-radius: var(--r2); background: var(--tint); animation: lr-pulse 1.4s ease-in-out infinite; }
    @keyframes lr-pulse { 50% { opacity: 0.55; } }
    @media (prefers-reduced-motion: reduce) { .lr-skel { animation: none; } }
    /* Phones: always two columns. With minmax(170px/220px) a 360–375px screen
       (335px of content) fitted only one, so each card filled the screen and
       the library looked nothing like it does on desktop. */
    @media (max-width: 599.98px) {
      .lr-grid, .lr-grid.books { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    }
    @media (max-width: 899.98px) {
      .lf-toggle { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--text); font: inherit; cursor: pointer; }
      .lf { max-width: none; flex-basis: 100%; }
      .lf:not(.open) { display: none; }
    }
  `,
  template: `
    <section class="lh">
      <div class="lh-in">
        <nav class="crumbs" [attr.aria-label]="dict().nav.library">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span aria-hidden="true">/</span><span>{{ dict().lib2.title }}</span>
        </nav>
        <div class="lh-top">
          <div>
            <h1>
              {{ sectionTitle() }}
              @if (activeLangName(); as name) {
                — <span [attr.dir]="activeLangDir()">{{ name }}</span>
              }
            </h1>
            <p>{{ sectionLede() }}</p>
            @if (activeLangName(); as name) {
              <button type="button" class="lh-lang" [attr.aria-label]="dict().lib2.removeFilter.replace('{name}', name)" (click)="setParam('itemLang', null)">
                {{ dict().lib2.allLangs }} <span aria-hidden="true">×</span>
              </button>
            }
          </div>
          <form class="lh-search" role="search" (submit)="search($event, qInput.value)">
            <label for="lib-q" class="sr">{{ dict().lib2.searchLabel }}</label>
            <input #qInput id="lib-q" type="search" name="q" [value]="query().q ?? ''" [placeholder]="dict().lib2.search" autocomplete="off" />
            <button type="submit">{{ dict().lib2.searchBtn }}</button>
          </form>
        </div>
        @if (searchTooShort()) {
          <p class="lh-hint" role="status">{{ dict().lib2.searchShort }}</p>
        }
        <nav class="lh-tabs" [attr.aria-label]="dict().lib2.tabs">
          @for (tab of tabs(); track tab.section) {
            <a [routerLink]="['/', locale(), 'library', tab.section]" [queryParams]="tabQuery()" [class.on]="tab.section === query().section" [attr.aria-current]="tab.section === query().section ? 'page' : null">
              {{ tab.label }}
              @if (tab.count !== null) {
                <small>{{ tab.count }}</small>
              }
            </a>
          }
        </nav>
      </div>
    </section>

    <div class="lb">
      <button type="button" class="lf-toggle" [attr.aria-expanded]="filtersOpen()" aria-controls="lib-filters" (click)="filtersOpen.set(!filtersOpen())">
        {{ filtersOpen() ? dict().lib2.hideFilters : dict().lib2.showFilters }}
        @if (activeFilterCount()) {
          ({{ activeFilterCount() }})
        }
      </button>

      <aside id="lib-filters" class="lf" [class.open]="filtersOpen()" [attr.aria-label]="dict().lib2.filters">
        <fieldset>
          <legend>{{ dict().lib2.lang }}</legend>
          <label class="opt">
            <input type="radio" name="lib-lang" [checked]="!query().itemLang" (change)="setParam('itemLang', null)" />
            <span>{{ dict().lib2.allLangs }}</span>
          </label>
          @for (l of languageOptions(); track l.code) {
            <label class="opt">
              <input type="radio" name="lib-lang" [checked]="query().itemLang === l.code" (change)="setParam('itemLang', l.code)" />
              <span [attr.dir]="l.direction">{{ l.nativeName }}</span>
              <small>{{ l.count }}</small>
            </label>
          }
        </fieldset>
        @if (timed()) {
          <fieldset>
            <legend>{{ dict().lib2.dur }}</legend>
            @for (d of durations; track d) {
              <label class="opt">
                <input type="checkbox" [checked]="query().dur.includes(d)" (change)="toggleDuration(d)" />
                <span>{{ durationLabel(d) }}</span>
              </label>
            }
            @if (query().section === 'all') {
              <p class="lf-note">{{ dict().lib2.durNote }}</p>
            }
          </fieldset>
        }
        <div>
          <label class="lf-l" for="lib-sort">{{ dict().lib2.sort }}</label>
          <select id="lib-sort" [value]="query().sort" (change)="setSort($any($event.target).value)">
            @for (s of sortOptions(); track s.value) {
              <option [value]="s.value" [selected]="s.value === query().sort">{{ s.label }}</option>
            }
          </select>
        </div>
        @if (activeFilterCount()) {
          <button type="button" class="lf-clear" (click)="clearFilters()">{{ dict().lib2.clear }}</button>
        }
      </aside>

      <section class="lr" [attr.aria-label]="sectionTitle()" aria-live="polite" [attr.aria-busy]="loading()">
        @if (!loadError() && (rows().length || total())) {
          <div class="lr-bar">
            <b>{{ dict().lib2.results.replace('{n}', '' + total()) }}</b>
            @if (query().q; as q) {
              <span class="lr-chip">«{{ q }}» <button type="button" [attr.aria-label]="dict().lib2.removeFilter.replace('{name}', q)" (click)="setParam('q', null)">×</button></span>
            }
          </div>
        }
        @if (loadError(); as message) {
          <app-empty-state [title]="message" />
        } @else if (loading() && !rows().length) {
          <ul class="lr-grid" role="list" aria-hidden="true">
            @for (n of skeleton; track n) {
              <li class="lr-skel"></li>
            }
          </ul>
        } @else if (!rows().length) {
          <app-empty-state [title]="activeFilterCount() ? dict().lib2.empty : dict().lib2.emptyAll" />
          @if (activeFilterCount()) {
            <p class="lr-more"><button type="button" class="btn btn-ghost" (click)="clearFilters()">{{ dict().lib2.clear }}</button></p>
          }
        } @else {
          <ul class="lr-grid" [class.books]="query().section === 'books'" role="list">
            @for (row of rows(); track row.kind + row.id) {
              <li>
                <app-library-card [row]="row" [mixed]="query().section === 'all'" [languageLabel]="languageLabel(row.languageCode)" [nativeDir]="directionOf(row.languageCode)" />
              </li>
            }
          </ul>
          @if (total() > rows().length) {
            <div class="lr-more">
              <span>{{ dict().lib2.shown.replace('{a}', '' + rows().length).replace('{n}', '' + total()) }}</span>
              <button type="button" class="btn btn-ghost" [disabled]="loading()" (click)="loadMore()">{{ dict().lib2.loadMore }}</button>
            </div>
          }
        }
      </section>
    </div>
  `,
})
export class LibraryListComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly durations = DURATIONS;
  readonly skeleton = [1, 2, 3, 4, 5, 6];

  private readonly section = toSignal(this.route.paramMap.pipe(map((p) => p.get('type'))), { initialValue: null });
  private readonly queryParams = toSignal(this.route.queryParamMap, { initialValue: null });

  /** The current query, read from the URL (unknown values fall back to the defaults). */
  readonly query = computed<Query>(() => {
    const raw = this.section();
    const section: LibrarySection = isLibrarySection(raw) ? raw : 'all';
    const qp = this.queryParams();
    const q = qp?.get('q')?.trim() || null;
    const sortRaw = qp?.get('sort') as LibrarySort | null;
    const sort = sortRaw && SORTS.includes(sortRaw) ? sortRaw : section === 'all' ? 'newest' : 'editor';
    const dur = TIMED.has(section) ? DURATIONS.filter((d) => (qp?.get('dur') ?? '').split(',').includes(d)) : [];
    return { section, itemLang: qp?.get('itemLang') || null, q: q && q.length >= MIN_SEARCH ? q : null, sort, dur };
  });
  readonly searchTooShort = computed(() => {
    const q = this.queryParams()?.get('q')?.trim();
    return !!q && q.length < MIN_SEARCH;
  });
  readonly timed = computed(() => TIMED.has(this.query().section));

  // Same trap as gate.component.ts (plan W0-2): a failed /languages must
  // degrade to codes, not throw on every read.
  readonly languages = toSignal(this.api.get<Language[]>('/languages').pipe(catchError(() => of([] as Language[]))), { initialValue: [] as Language[] });
  private readonly byCode = computed(() => new Map(this.languages().map((l) => [l.code, l])));
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly rows = signal<LibraryFeedRow[]>([]);
  readonly total = signal(0);
  readonly filtersOpen = signal(false);
  private page = 1;
  private currentKey = '';

  constructor() {
    // An unknown section (an old or mistyped link) lands on "all", keeping its filters.
    effect(() => {
      const raw = this.section();
      if (raw !== null && !isLibrarySection(raw)) {
        untracked(() => this.router.navigate(['/', this.locale(), 'library', 'all'], { queryParamsHandling: 'preserve', replaceUrl: true }));
      }
    });

    effect(() => {
      const query = this.query();
      untracked(() => this.fetch(query, 1, false));
    });

    effect(() => {
      const query = this.query();
      const locale = this.locale();
      untracked(() =>
        this.seo.set({
          title: `${this.sectionTitle()} — ${this.dict().short}`,
          description: this.sectionLede(),
          path: `/library/${query.section}`,
          locale,
          // A search result page is not worth indexing; the plain sections are.
          robots: query.q ? 'noindex' : undefined,
        }),
      );
    });
  }

  // ---- data ----

  private fetch(query: Query, page: number, append: boolean): void {
    const key = keyOf(query);
    this.currentKey = key;
    this.loading.set(true);
    if (!append) this.loadError.set(null);
    this.request(query, page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (key !== this.currentKey) return; // superseded (plan B3/H3)
          this.rows.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.page = page;
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          if (key !== this.currentKey) return;
          this.loading.set(false);
          if (!append) {
            this.rows.set([]);
            this.total.set(0);
          }
          this.loadError.set(err.uiMessage ?? this.dict().lib2.error);
        },
      });
  }

  /** One page for a query, as feed rows — whichever endpoint backs the section. */
  private request(query: Query, page: number): Observable<Paginated<LibraryFeedRow>> {
    const params = {
      limit: LIMIT,
      page,
      itemLang: query.itemLang ?? undefined,
      q: query.q ?? undefined,
      sort: query.sort,
      dur: query.dur.length ? query.dur.join(',') : undefined,
    };
    const s = query.section;
    if (s === 'all') return this.api.get<Paginated<LibraryFeedRow>>('/library/all', params);
    if (isLibraryDocumentSlug(s)) {
      return this.api
        .get<Paginated<LibraryDocument>>(`/library-documents/${s}`, { ...params, dur: undefined })
        .pipe(map((res) => ({ ...res, data: res.data.map((d) => ({ kind: 'document' as const, ...d })) })));
    }
    return this.api
      .get<Paginated<LibraryItem>>(`/library/${s}`, params)
      .pipe(map((res) => ({ ...res, data: res.data.map((i) => ({ kind: 'item' as const, ...i })) })));
  }

  loadMore(): void {
    this.fetch(this.query(), this.page + 1, true);
  }

  // ---- header ----

  readonly sectionTitle = computed(() => {
    const s = this.query().section;
    return s === 'all' ? this.dict().lib2.title : this.dict().lib[s];
  });
  readonly sectionLede = computed(() => {
    const s = this.query().section;
    return s === 'all' ? this.dict().lib2.lede : this.dict().libPage[s].lede;
  });
  readonly activeLangName = computed(() => {
    const code = this.query().itemLang;
    return code ? (this.byCode().get(code)?.nativeName ?? code) : null;
  });
  readonly activeLangDir = computed(() => {
    const code = this.query().itemLang;
    return code ? (this.byCode().get(code)?.direction ?? null) : null;
  });

  /**
   * Section tabs with counts — for the filtered language when there is one
   * (its libraryCounts), else the site's totals from /home.
   */
  readonly tabs = computed(() => {
    const code = this.query().itemLang;
    const counts: Partial<Record<string, number>> | undefined = code ? this.byCode().get(code)?.libraryCounts : this.home()?.library.counts;
    return LIBRARY_SECTIONS.map((section) => {
      let count: number | null = null;
      if (counts) {
        count = section === 'all' ? Object.values(counts).reduce((a: number, b) => a + (b ?? 0), 0) : (counts[LIBRARY_TYPE_BY_SLUG[section]] ?? 0);
      }
      return { section, label: section === 'all' ? this.dict().lib2.all : this.dict().lib[section], count };
    });
  });
  /** Tabs keep the language and search; sort and length are per section. */
  readonly tabQuery = computed(() => ({ itemLang: this.query().itemLang ?? undefined, q: this.query().q ?? undefined }));

  // ---- filters ----

  /** Languages with something in this section (plus the active one), with their count. */
  readonly languageOptions = computed(() => {
    const { section, itemLang } = this.query();
    return this.languages()
      .map((l) => {
        const c = (l.libraryCounts ?? {}) as Partial<Record<string, number>>;
        const count = section === 'all' ? Object.values(c).reduce((a: number, b) => a + (b ?? 0), 0) : (c[LIBRARY_TYPE_BY_SLUG[section]] ?? 0);
        return { code: l.code, nativeName: l.nativeName, direction: l.direction, count };
      })
      .filter((l) => l.count > 0 || l.code === itemLang);
  });

  readonly sortOptions = computed(() => {
    const d = this.dict().lib2;
    return [
      { value: 'editor', label: d.sortEditor },
      { value: 'newest', label: d.sortNewest },
      { value: 'title', label: d.sortTitle },
    ];
  });

  readonly activeFilterCount = computed(() => {
    const q = this.query();
    return (q.itemLang ? 1 : 0) + (q.q ? 1 : 0) + (q.dur.length ? 1 : 0);
  });

  durationLabel(d: DurationBucket): string {
    const l = this.dict().lib2;
    return d === 'short' ? l.durShort : d === 'medium' ? l.durMedium : l.durLong;
  }

  setParam(key: 'itemLang' | 'q', value: string | null): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { [key]: value }, queryParamsHandling: 'merge' });
  }

  setSort(value: string): void {
    const def = this.query().section === 'all' ? 'newest' : 'editor';
    this.router.navigate([], { relativeTo: this.route, queryParams: { sort: value === def ? null : value }, queryParamsHandling: 'merge' });
  }

  toggleDuration(d: DurationBucket): void {
    const current = new Set(this.query().dur);
    if (current.has(d)) current.delete(d);
    else current.add(d);
    const next = DURATIONS.filter((x) => current.has(x));
    this.router.navigate([], { relativeTo: this.route, queryParams: { dur: next.length ? next.join(',') : null }, queryParamsHandling: 'merge' });
  }

  search(event: Event, value: string): void {
    event.preventDefault();
    const q = value.trim();
    this.router.navigate([], { relativeTo: this.route, queryParams: { q: q || null }, queryParamsHandling: 'merge' });
  }

  clearFilters(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  // ---- cards ----

  languageLabel(code: string | null): string | null {
    return code ? (this.byCode().get(code)?.nativeName ?? null) : null;
  }

  directionOf(code: string | null): 'ltr' | 'rtl' {
    return (code && this.byCode().get(code)?.direction) || 'ltr';
  }
}
