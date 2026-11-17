import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import { formatDuration } from '../../../core/format';
import { LIBRARY_TYPES, type LibrarySlug } from '../../../core/nav-data';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLanguage, AdminLibraryDocument, AdminLibraryItem, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import type { ColumnDef, ThumbnailDef } from '../kernel/collection-config';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { publicPageHref } from '../kernel/public-page-link';
import { LibraryWizardComponent } from './library-wizard.component';
import { ADMIN_LIB, PROVIDER_NAMES, TYPE_BY_SLUG, type AdminLibType } from './library-admin';

type Row = (AdminLibraryItem | AdminLibraryDocument) & { id: string };
type Status = 'all' | 'pub' | 'draft' | 'broken';

const PAGE_SIZE = 25;

/**
 * Library redesign, admin option B — one screen for all six library types
 * (each admin menu entry opens it on its own tab, via `data.section` in
 * admin.routes.ts), replacing the two old screens. Section tabs, status
 * chips (published / draft / broken link), a search and real pagination —
 * all on the server, so nothing past the old 200-row cut-off is hidden —
 * and the paste-first wizard for adding and editing.
 */
@Component({
  selector: 'app-admin-library-hub',
  imports: [RouterLink, CollectionTableComponent, LibraryWizardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lh-tabs { display: flex; gap: 4px; overflow-x: auto; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 6px; margin-bottom: 12px; }
    .lh-tabs a { padding: 10px 14px; border-radius: 10px; text-decoration: none; white-space: nowrap; color: var(--text-2); font-size: 0.92rem; min-height: 44px; display: inline-flex; align-items: center; }
    .lh-tabs a.on { background: var(--accent-bg); color: var(--accent); font-weight: 700; box-shadow: inset 0 0 0 1px var(--accent-line); }
    .lh-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
    .lh-chip { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--surface); color: var(--text-2); font: inherit; font-size: 0.85rem; cursor: pointer; }
    .lh-chip.on { background: var(--teal-900); border-color: var(--teal-900); color: #fff; }
    .lh-chip.broken.on { background: var(--danger-fg); border-color: var(--danger-fg); }
    .lh-search { margin-inline-start: auto; min-height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; font: inherit; font-size: 1rem; min-width: 220px; background: var(--surface); color: var(--text); }
    .lh-pager { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 12px; font-size: 0.85rem; color: var(--muted); }
    .lh-pager div { display: flex; gap: 6px; }
    @media (max-width: 599.98px) { .lh-search { min-width: 0; flex: 1 1 100%; margin-inline-start: 0; } }
  `,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /library/{{ section() }}/</span>
        <h1>{{ w().title }} · {{ dict().lib[section()] }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ w().add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ w().open }} →</a>
      </div>
    </div>

    <nav class="lh-tabs" [attr.aria-label]="w().tabs">
      @for (s of sections; track s) {
        <a [routerLink]="['/admin', 'library', s]" [class.on]="s === section()" [attr.aria-current]="s === section() ? 'page' : null">{{ dict().lib[s] }}</a>
      }
    </nav>

    <div class="lh-bar">
      @for (c of statusChips(); track c.value) {
        <button type="button" class="lh-chip" [class.on]="status() === c.value" [class.broken]="c.value === 'broken'" [attr.aria-pressed]="status() === c.value" (click)="setStatus(c.value)">{{ c.label }}</button>
      }
      <label for="lh-q" class="sr">{{ w().search }}</label>
      <input id="lh-q" type="search" class="lh-search" [placeholder]="w().search" [value]="q()" (input)="onSearch($any($event.target).value)" />
    </div>

    <div class="panel">
      <app-collection-table
        [collection]="collection()"
        [rows]="rows()"
        [total]="total()"
        [columns]="columns()"
        [thumbnail]="thumbnail"
        [publishable]="true"
        [sortable]="status() === 'all' && !q()"
        [toolbar]="false"
        (edit)="edit($event)"
        (changed)="load()"
      />
      @if (pages() > 1) {
        <div class="lh-pager">
          <span>{{ shownLabel() }}</span>
          <div>
            <button type="button" class="btn btn-ghost sm" [disabled]="page() <= 1" (click)="go(page() - 1)">{{ w().prev }}</button>
            <span>{{ w().page.replace('{p}', '' + page()).replace('{n}', '' + pages()) }}</span>
            <button type="button" class="btn btn-ghost sm" [disabled]="page() >= pages()" (click)="go(page() + 1)">{{ w().next }}</button>
          </div>
        </div>
      }
    </div>

    <app-library-wizard
      [open]="wizardOpen()"
      [initialType]="type()"
      [row]="editing()"
      [languages]="languages()"
      (saved)="onSaved()"
      (closed)="closeWizard()"
      (openExisting)="openById($event)"
    />
  `,
})
export class AdminLibraryHubComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly assetLookup = inject(AssetLookupService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly w = computed(() => this.dict().admin.libW);
  readonly sections = LIBRARY_TYPES;

  readonly section = toSignal(this.route.data.pipe(map((d) => (d['section'] as LibrarySlug) ?? 'audios')), { initialValue: 'audios' as LibrarySlug });
  readonly type = computed<AdminLibType>(() => TYPE_BY_SLUG[this.section()]);
  readonly collection = computed(() => ADMIN_LIB[this.type()].collection);
  readonly isLinkType = computed(() => ['audio', 'video', 'podcast'].includes(this.type()));
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), `library/${this.section()}`));

  readonly status = signal<Status>('all');
  readonly q = signal('');
  readonly page = signal(1);
  readonly rows = signal<Row[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly languages = signal<AdminLanguage[]>([]);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.total() ?? 0) / PAGE_SIZE)));

  readonly wizardOpen = signal(false);
  readonly editing = signal<Record<string, unknown> | null>(null);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private loadSeq = 0;

  readonly statusChips = computed(() => {
    const w = this.w();
    const chips: { value: Status; label: string }[] = [
      { value: 'all', label: w.stAll },
      { value: 'pub', label: w.stPub },
      { value: 'draft', label: w.stDraft },
    ];
    // Only provider links are checked nightly (isAvailable).
    if (this.isLinkType()) chips.push({ value: 'broken', label: w.stBroken });
    return chips;
  });

  readonly thumbnail: ThumbnailDef<Row> = {
    publicId: (r) => this.assetLookup.byId(r.coverAssetId)?.publicId,
    alt: (r) => r.titleAr,
    kind: (r) => (r.type === 'book' || r.type === 'file' ? 'pdf' : r.type),
  };

  readonly columns = computed<ColumnDef<Row>[]>(() => {
    const a = this.dict().admin;
    const lang = (code: string | null) => (code ? (this.languages().find((l) => l.code === code)?.nameAr ?? code) : '—');
    const cols: ColumnDef<Row>[] = [
      { label: a.fTitleAr, value: (r) => r.titleAr, secondary: (r) => r.titleEn, isPrimary: true },
      { label: a.fLang, value: (r) => lang(r.languageCode) },
    ];
    if (this.isLinkType()) {
      cols.push({ label: a.fSourceUrl, value: (r) => PROVIDER_NAMES[(r as AdminLibraryItem).sourceType ?? ''] ?? '—' });
      cols.push({ label: a.fDur, value: (r) => formatDuration((r as AdminLibraryItem).durationSeconds) || '—', mono: true });
    } else if (this.type() === 'image') {
      cols.push({ label: a.fDate, value: (r) => (r as AdminLibraryItem).publishedOn ?? '—', mono: true });
    } else {
      cols.push({ label: a.libDocs.target, value: (r) => ((r as AdminLibraryDocument).fileAssetId ? 'PDF' : (r as AdminLibraryDocument).externalUrl || '—'), mono: true });
    }
    if (this.collection() === 'library') cols.push({ label: '★', value: (r) => ((r as AdminLibraryItem).isFeatured ? '★' : '—') });
    return cols;
  });

  constructor() {
    this.assetLookup.ensureLoaded();
    this.api
      .list<PagedResult<AdminLanguage>>('languages', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.languages.set(res.data));

    // A new section starts from the first page with no filter.
    effect(() => {
      this.section();
      untracked(() => {
        this.status.set('all');
        this.q.set('');
        this.page.set(1);
        this.load();
      });
    });
  }

  load(): void {
    const seq = ++this.loadSeq;
    const status = this.status();
    const params: Record<string, string | number | undefined> = {
      type: this.type(),
      page: this.page(),
      limit: PAGE_SIZE,
      q: this.q().trim() || undefined,
      published: status === 'pub' || status === 'broken' ? 'true' : status === 'draft' ? 'false' : undefined,
      // The kernel filters on any real column; isAvailable is a tinyint.
      isAvailable: status === 'broken' ? '0' : undefined,
    };
    this.api
      .list<PagedResult<Row>>(this.collection(), params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (seq !== this.loadSeq) return;
          this.rows.set(res.data);
          this.total.set(res.total);
        },
        error: (err: ApiError) => {
          if (seq !== this.loadSeq) return;
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  setStatus(status: Status): void {
    this.status.set(status);
    this.page.set(1);
    this.load();
  }

  onSearch(value: string): void {
    this.q.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.load();
    }, 300);
  }

  go(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pages()));
    this.load();
  }

  readonly shownLabel = computed(() => {
    const total = this.total() ?? 0;
    const a = (this.page() - 1) * PAGE_SIZE + 1;
    const b = Math.min(total, this.page() * PAGE_SIZE);
    return this.w().shown.replace('{a}', String(a)).replace('{b}', String(b)).replace('{n}', String(total));
  });

  add(): void {
    this.editing.set(null);
    this.wizardOpen.set(true);
  }

  /** Edits the full row (a list row may lack long text — AFRICA-PERF-2.6). */
  edit(row: Row): void {
    this.api.get<Record<string, unknown>>(this.collection(), row.id).subscribe({
      next: (full) => this.openWith(full),
      error: () => this.openWith({ ...row }),
    });
  }

  /** The wizard's duplicate warning: open the existing link item instead. */
  openById(id: string): void {
    this.api.get<Record<string, unknown>>('library', id).subscribe({
      next: (full) => this.openWith(full),
      error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
    });
  }

  private openWith(row: Record<string, unknown>): void {
    this.wizardOpen.set(false);
    this.editing.set(row);
    // Re-open on the next tick so the wizard restarts with the new row.
    queueMicrotask(() => this.wizardOpen.set(true));
  }

  onSaved(): void {
    this.closeWizard();
    this.load();
  }

  closeWizard(): void {
    this.wizardOpen.set(false);
    this.editing.set(null);
  }
}
