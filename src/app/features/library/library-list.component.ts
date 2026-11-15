import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { DomSanitizer } from '@angular/platform-browser';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { LIBRARY_TYPES, LIBRARY_TYPE_BY_SLUG, isLibraryDocumentSlug } from '../../core/nav-data';
import type { ApiError } from '../../core/interceptors/error.interceptor';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { SideNavComponent, type SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';
import { FilterPillsComponent, type FilterPill } from '../../shared/ui/filter-pills/filter-pills.component';
import { MediaCardComponent } from '../../shared/ui/media-card/media-card.component';
import { AudioRowComponent } from '../../shared/ui/audio-row/audio-row.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { DialogComponent } from '../../shared/ui/dialog/dialog.component';
import { LibraryDocComponent } from '../../shared/ui/library-doc/library-doc.component';
import type { HomePayload, Language, LibraryDocument, LibraryItem, Paginated } from '../../core/api-types.public';
import { safeEmbedUrl } from '../../core/embed-url';
import type { LibrarySlug } from '../../core/nav-data';

const LIMIT = 24;

@Component({
  selector: 'app-library-list',
  imports: [EmptyStateComponent, SideNavComponent, FilterPillsComponent, MediaCardComponent, AudioRowComponent, ImgComponent, DialogComponent, LibraryDocComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs"><a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().lib[type()] }}</span></nav>
        <!-- docs/42 §5: arriving from a language chip, the heading names the
             language, with a chip that clears the filter. -->
        @if (activeLangName(); as name) {
          <h1>{{ dict().lib[type()] }} — <span [attr.dir]="activeLangDir()">{{ name }}</span></h1>
          <button type="button" class="lib-lang-chip" [attr.aria-label]="dict().libPage.clearLang" (click)="setLang('all')">
            {{ dict().libPage.allLangs }} <span aria-hidden="true">×</span>
          </button>
        } @else {
          <h1>{{ dict().lib[type()] }}</h1>
        }
        <p>{{ dict().libPage[type()].lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      <div class="page">
        <app-side-nav [entries]="sideNavEntries()" [ariaLabel]="dict().nav.library" />
        <div>
          @if (langPills().length > 1 || activeLang() !== 'all') {
            <!-- Also shown with a single (or zero) known pill while a
                 filter is active: landing directly on a deep link like
                 ?itemLang=ha seeds the per-type facet set with only that
                 one code, which used to hide the whole bar — including the
                 "All" button — and trap the visitor on a filtered view
                 with no way to clear it (plan W0-1, through a different
                 door). -->
            <app-filter-pills [pills]="langPills()" [active]="activeLang()" [allLabel]="dict().all" (select)="setLang($event)" />
          }

          @if (loadError(); as message) {
            <app-empty-state [title]="message" />
          } @else if (loading() && !shownCount()) {
            <p>…</p>
          } @else if (!shownCount()) {
            <app-empty-state [title]="dict().libPage[type()].empty" />
          } @else if (type() === 'books') {
            <!-- API 021: «الكتب» — cover-led cards. -->
            <ul class="ldoc-books" role="list">
              @for (doc of docs(); track doc.id) {
                <li><app-library-doc [doc]="doc" layout="book" /></li>
              }
            </ul>
          } @else if (type() === 'files') {
            <!-- API 021: «الملفات» — a PDF to read/download, or a link to anywhere. -->
            <ul class="ldoc-files" role="list">
              @for (doc of docs(); track doc.id) {
                <li><app-library-doc [doc]="doc" layout="file" /></li>
              }
            </ul>
          } @else if (type() === 'audios' || type() === 'podcasts') {
            <div class="audio-list">
              @for (item of items(); track item.id) {
                <app-audio-row
                  [item]="item"
                  [showEpisode]="type() === 'podcasts'"
                  [nativeDir]="nativeDir(item)"
                  [languageLabel]="languageLabel(item)"
                  (play)="openPlayer(item)"
                />
              }
            </div>
          } @else if (type() === 'videos') {
            <div class="media-grid">
              @for (item of items(); track item.id) {
                <app-media-card [item]="item" [nativeDir]="nativeDir(item)" (play)="openPlayer(item)" />
              }
            </div>
          } @else {
            <div class="gallery">
              @for (item of items(); track item.id) {
                <button type="button" (click)="openPlayer(item)">
                  <span class="pic"><app-img [publicId]="item.coverAsset?.publicId" [alt]="item.coverAsset?.alt ?? item.title" [width]="item.coverAsset?.widthPx ?? null" [height]="item.coverAsset?.heightPx ?? null" /></span>
                  <span class="cap">{{ item.title }}</span>
                </button>
              }
            </div>
          }

          @if (!loadError() && total() > shownCount()) {
            <div class="load-more-wrap">
              <button class="btn btn-ghost" type="button" [disabled]="loading()" (click)="loadMore()">{{ dict().viewAll }}</button>
            </div>
          }
        </div>
      </div>
    </div>

    <app-dialog [open]="!!playing()" [heading]="playing()?.title ?? ''" [wide]="true" (close)="playing.set(null)">
      @if (playing(); as item) {
        @if (item.type === 'image') {
          <!-- FR-L-05: an image has no embedUrl at all, so the old
               "iframe or nothing" body showed a title and a blank modal. -->
          <div class="lightbox">
            <app-img
              [publicId]="item.coverAsset?.publicId"
              [alt]="item.coverAsset?.alt ?? item.title"
              [width]="item.coverAsset?.widthPx ?? null"
              [height]="item.coverAsset?.heightPx ?? null"
            />
            @if (item.description) {
              <p class="cap">{{ item.description }}</p>
            }
          </div>
        } @else {
          <!-- FR-L-06/07: cover, presenter, language and description
               alongside the provider player, and a placeholder note (not a
               blank/broken frame) when there's no usable source. -->
          <div class="player">
            <div class="pic">
              @if (safeEmbed(); as embed) {
                <!-- docs/42 §3: same attributes as the hero's intro video. -->
                <iframe
                  [src]="embed"
                  [title]="item.title"
                  referrerpolicy="strict-origin-when-cross-origin"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowfullscreen
                ></iframe>
              } @else if (item.coverAsset; as cover) {
                <app-img [publicId]="cover.publicId" [alt]="cover.alt ?? item.title" [width]="cover.widthPx" [height]="cover.heightPx" [kind]="item.type" />
              } @else {
                <p class="note">{{ dict().libPage.proto }}</p>
              }
            </div>
            <h3>{{ item.title }}</h3>
            @if (item.nativeTitle) {
              <span class="sub" [attr.dir]="nativeDir(item)">{{ item.nativeTitle }}</span>
            }
            @if (item.presenter) {
              <p class="meta">{{ dict().libPage.by }} {{ item.presenter }}</p>
            }
            @if (languageLabel(item); as lang) {
              <p class="meta">{{ lang }}</p>
            }
            @if (item.description) {
              <p class="desc">{{ item.description }}</p>
            }
          </div>
        }
      }
    </app-dialog>
  `,
  styles: `
    .ldoc-books,
    .ldoc-files {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 18px;
    }
    .ldoc-books { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    @media (min-width: 760px) {
      .ldoc-books { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 1280px) {
      .ldoc-books { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    }
    .ldoc-books > li { display: grid; }
    .ldoc-files { gap: 14px; }
  `,
})
export class LibraryListComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly type = toSignal(this.route.paramMap.pipe(map((p) => (p.get('type') as LibrarySlug) ?? 'audios')), {
    initialValue: 'audios' as LibrarySlug,
  });
  readonly activeLang = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('itemLang') ?? 'all')), { initialValue: 'all' });

  // Same trap as gate.component.ts's identical call (plan W0-2): an
  // `initialValue: []` reads as a safe fallback but isn't one — a signal
  // built from an errored observable throws when read, not just once but
  // on every consuming computed's recomputation. Labels degrade to
  // language codes (still functional) rather than the page failing.
  readonly languages = toSignal(
    this.api.get<Language[]>('/languages').pipe(catchError(() => of([] as Language[]))),
    { initialValue: [] as Language[] },
  );
  private readonly directionByCode = computed(() => new Map(this.languages().map((l) => [l.code, l.direction])));
  private readonly nativeNameByCode = computed(() => new Map(this.languages().map((l) => [l.code, l.nativeName])));

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly items = signal<LibraryItem[]>([]);
  /** «الكتب» / «الملفات» (API 021) — a different endpoint and shape from the media items. */
  readonly docs = signal<LibraryDocument[]>([]);
  readonly shownCount = computed(() => (isLibraryDocumentSlug(this.type()) ? this.docs().length : this.items().length));
  readonly total = signal(0);
  private page = 1;

  // Populated by every successful fetch, filtered or not, and only ever
  // unioned within a type — never replaced, and never carried across types.
  // The within-a-type union fixes the self-erasing filter bar: deriving
  // pills straight from `items()` meant selecting a language shrank the
  // result set, which shrank the pill set, which hid the filter bar itself
  // (plan W0-1). Keying the accumulator by type is what stops
  // /library/audios's pills leaking into /library/videos as empty-result
  // filters (plan H2) — this component is reused across all four
  // `/library/:type` routes, so an unkeyed set would otherwise persist
  // across a type switch. Deliberately not cleared on type change either:
  // the outgoing type's in-flight response would just re-seed it after
  // the clear (see the superseded-response guard in fetchPage below).
  private readonly facetCodesByType = signal<ReadonlyMap<LibrarySlug, ReadonlySet<string>>>(new Map());
  private static readonly EMPTY_CODES: ReadonlySet<string> = new Set();

  constructor() {
    // Re-fetches from page 1 whenever the route type or the language filter
    // changes; `loadMore()` appends subsequent pages onto `items` instead
    // (plan correction 8 — these are real paginated envelopes, not flat
    // arrays).
    effect(() => {
      const type = this.type();
      const lang = this.activeLang();
      untracked(() => this.fetchPage(type, lang, 1, false));
    });

    // Inside an effect, not the constructor body, so it re-runs on every
    // route/locale change instead of only reflecting the first navigation
    // (plan W4-2 — this component is reused across `/library/:type`).
    effect(() => {
      const type = this.type();
      const locale = this.locale();
      untracked(() => {
        this.seo.set({
          title: `${this.dict().lib[type]} — ${this.dict().short}`,
          description: this.dict().libPage[type].lede,
          path: `/library/${type}`,
          locale,
        });
      });
    });
  }

  private fetchPage(type: LibrarySlug, lang: string, page: number, append: boolean): void {
    if (isLibraryDocumentSlug(type)) {
      this.fetchDocs(type, lang, page, append);
      return;
    }
    this.loading.set(true);
    if (!append) this.loadError.set(null);
    this.api
      .get<Paginated<LibraryItem>>(`/library/${type}`, { limit: LIMIT, page, itemLang: lang === 'all' ? undefined : lang })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          // Drop the response if the route has moved on since this request
          // was sent. This component is reused (not destroyed) across
          // `/library/:type` and `?itemLang=` changes on the same route
          // config — takeUntilDestroyed above only guards the destroy
          // case, not a param change mid-flight — so without this check, a
          // slower "audios" response landing after a faster "videos" one
          // would overwrite the correct list with the wrong type's items
          // under the right pill (H3).
          if (type !== this.type() || lang !== this.activeLang()) return;
          this.items.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.page = page;
          this.loading.set(false);
          this.loadError.set(null);
          this.facetCodesByType.update((byType) => {
            const next = new Map(byType);
            const current = next.get(type) ?? LibraryListComponent.EMPTY_CODES;
            const updated = new Set(current);
            for (const item of res.data) updated.add(item.languageCode);
            next.set(type, updated);
            return next;
          });
        },
        error: (err: ApiError) => {
          if (type !== this.type() || lang !== this.activeLang()) return;
          this.loading.set(false);
          if (!append) {
            this.items.set([]);
            this.total.set(0);
          }
          this.loadError.set(err.uiMessage ?? this.dict().libPage[type].empty);
        },
      });
  }

  /** Same flow as fetchPage (superseded-response guard, facet union), against GET /library-documents/:type. */
  private fetchDocs(type: LibrarySlug, lang: string, page: number, append: boolean): void {
    this.loading.set(true);
    if (!append) this.loadError.set(null);
    this.api
      .get<Paginated<LibraryDocument>>(`/library-documents/${type}`, { limit: LIMIT, page, itemLang: lang === 'all' ? undefined : lang })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (type !== this.type() || lang !== this.activeLang()) return;
          this.docs.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.page = page;
          this.loading.set(false);
          this.loadError.set(null);
          this.facetCodesByType.update((byType) => {
            const next = new Map(byType);
            const updated = new Set(next.get(type) ?? LibraryListComponent.EMPTY_CODES);
            for (const doc of res.data) if (doc.languageCode) updated.add(doc.languageCode);
            next.set(type, updated);
            return next;
          });
        },
        error: (err: ApiError) => {
          if (type !== this.type() || lang !== this.activeLang()) return;
          this.loading.set(false);
          if (!append) {
            this.docs.set([]);
            this.total.set(0);
          }
          this.loadError.set(err.uiMessage ?? this.dict().libPage[type].empty);
        },
      });
  }

  readonly langPills = computed<FilterPill[]>(() => {
    const codes = this.facetCodesByType().get(this.type()) ?? LibraryListComponent.EMPTY_CODES;
    return this.languages()
      .filter((l) => codes.has(l.code))
      .map((l) => ({ code: l.code, label: l.nativeName }));
  });

  // Plan L5: mirrors governance.component.ts's countFor pattern — the
  // per-type totals are already in hand on HomePayload.library.counts,
  // reached the same way governance reaches HomePayload.governance (the
  // shared /home resolver's data, inherited onto this route via
  // paramsInheritanceStrategy: 'always'). undefined (badge hidden) rather
  // than 0 while /home hasn't resolved yet, same reasoning as governance's
  // countFor: a hidden badge beats a stale zero.
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly sideNavEntries = computed<SideNavEntry[]>(() => {
    const counts = this.home()?.library.counts;
    return LIBRARY_TYPES.map((slug) => ({
      routerLink: ['/', this.locale(), 'library', slug],
      label: this.dict().lib[slug],
      count: counts?.[LIBRARY_TYPE_BY_SLUG[slug]],
      // docs/42 §5: switching type keeps the language filter.
      queryParamsHandling: 'preserve' as const,
    }));
  });

  /** The filtered language's own name for the heading — its code until
   * `/languages` resolves, null with no filter. */
  readonly activeLangName = computed(() => {
    const code = this.activeLang();
    if (code === 'all') return null;
    return this.nativeNameByCode().get(code) ?? code;
  });
  readonly activeLangDir = computed(() => this.directionByCode().get(this.activeLang()) ?? null);

  readonly playing = signal<LibraryItem | null>(null);
  // safeEmbedUrl() (plan L10) is belt-and-braces over the real enforcement
  // layer, `frame-src` itself — this is always built from `embedUrl`,
  // never `sourceUrl`.
  readonly safeEmbed = computed(() => {
    const url = safeEmbedUrl(this.playing()?.embedUrl);
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  nativeDir(item: LibraryItem): 'ltr' | 'rtl' {
    return this.directionByCode().get(item.languageCode) ?? 'ltr';
  }

  // FR-L-03/FR-L-06: audio/podcast rows and the player both need a
  // human-readable language name, not the bare code on the item itself.
  languageLabel(item: LibraryItem): string | null {
    return this.nativeNameByCode().get(item.languageCode) ?? null;
  }


  setLang(code: string): void {
    // `itemLang`, not `lang` — the UI locale already owns `lang` in the
    // route path, and `?lang=` on this same query string used to collide
    // with it: `localeInterceptor` (locale.interceptor.ts) clobbers any
    // `lang` param on the way to the API, so a content-language filter
    // sent under that name never reached the backend, which itself only
    // reads `itemLang` on this endpoint. A distinct name removes the
    // collision at both ends.
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { itemLang: code === 'all' ? null : code },
      queryParamsHandling: 'merge',
    });
  }

  loadMore(): void {
    this.fetchPage(this.type(), this.activeLang(), this.page + 1, true);
  }

  openPlayer(item: LibraryItem): void {
    this.playing.set(item);
  }
}
