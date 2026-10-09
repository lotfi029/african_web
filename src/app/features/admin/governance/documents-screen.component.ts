import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminDocCategory, AdminDocument, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

interface RouteData {
  menuKey: 'plans' | 'strategicPlans' | 'financialReports' | 'reports' | 'policies' | 'regulations' | 'committees' | 'govdocs' | 'allDocs';
  /** 'single' -> exactly the category whose slug is `slug`; 'rest' ->
   * every category whose slug is NOT in `excludeSlugs` (doc 52 §1.6: the
   * all-documents screen, `excludeSlugs: []`). Never
   * hardcodes a category id — both modes resolve ids from a live
   * `admin/doc-categories` fetch (ground truth: "never hardcode which
   * category id is which"). */
  mode: 'single' | 'rest';
  slug?: string;
  excludeSlugs?: string[];
}

/** `admin/documents?categoryId=` — one kernel config backs plans,
 * reports and govdocs (screen -> endpoint map). */
@Component({
  selector: 'app-admin-documents-screen',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }}</span>
        <h1>{{ dict().admin.menu[data().menuKey] }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" [disabled]="!categories().length" (click)="add()">+ {{ dict().admin.add }}</button>
        @if (publicHref(); as href) {
          <a class="btn btn-ghost sm" [href]="href" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
        }
      </div>
    </div>
    <app-inline-editor collection="documents" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" [validate]="validate" [transform]="transform" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    @for (cat of categories(); track cat.id) {
      <div class="panel">
        <h3>{{ cat.nameAr }} <span class="pill ok">{{ rows()[cat.id]?.length ?? 0 }}</span></h3>
        <app-collection-table collection="documents" [rows]="rows()[cat.id] ?? []" [total]="totals()[cat.id]" [columns]="columnsFor(cat.layout)" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load(cat.id)" />
      </div>
    }
  `,
})
export class AdminDocumentsScreenComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly data = toSignal(this.route.data.pipe(map((d) => d as unknown as RouteData)), { initialValue: { menuKey: 'plans', mode: 'single', slug: 'plans' } as RouteData });
  // `mode:'rest'` (all documents) has no single public page to link to.
  readonly publicHref = computed(() => (this.data().mode === 'single' ? publicPageHref(this.localeSvc.locale(), `governance/${this.data().slug}`) : null));

  readonly allCategories = signal<AdminDocCategory[]>([]);
  readonly categories = computed(() => {
    const d = this.data();
    const all = this.allCategories();
    return d.mode === 'single' ? all.filter((c) => c.slug === d.slug) : all.filter((c) => !(d.excludeSlugs ?? []).includes(c.slug));
  });

  /** The one category's layout on a single-category screen, else null. */
  readonly layout = computed(() => {
    const cats = this.categories();
    return cats.length === 1 ? cats[0].layout : null;
  });

  readonly rows = signal<Record<string, AdminDocument[]>>({});
  readonly totals = signal<Record<string, number>>({});
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  /** Doc 52 §1.6: per panel — a by_order category has no year, so its first column is the version (the all-documents screen mixes both). */
  private readonly columnsByLayout = computed<Record<AdminDocCategory['layout'], ColumnDef<AdminDocument>[]>>(() => {
    const a = this.dict().admin;
    const g = this.dict().govPage;
    const rest: ColumnDef<AdminDocument>[] = [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.fFile, value: (r) => (r.assetId ? 'PDF' : '—'), mono: true },
    ];
    return {
      by_year: [{ label: g.year, value: (r) => r.year ?? '—', mono: true }, ...rest],
      by_order: [{ label: a.fVersion, value: (r) => r.version ?? '—', mono: true }, ...rest],
    };
  });

  columnsFor(layout: AdminDocCategory['layout']): ColumnDef<AdminDocument>[] {
    return this.columnsByLayout()[layout];
  }

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const cats = this.categories();
    const base: FieldDef[] = cats.length > 1 ? [{ name: 'categoryId', label: a.fCategory, kind: 'select', required: true, options: cats.map((c) => ({ value: c.id, label: c.nameAr })) }] : [];
    return [
      ...base,
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, full: true, maxLength: 255 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', full: true, maxLength: 255 },
      // Doc 52 §1.6: by_year pages group by year; by_order pages show a
      // version and an effective date. The all-documents screen (several
      // categories, any layout) keeps all three.
      ...(this.layout() !== 'by_order' ? [{ name: 'year', label: a.fYear, kind: 'text', dir: 'ltr' } as FieldDef] : []),
      ...(this.layout() !== 'by_year'
        ? [{ name: 'version', label: a.fVersion, kind: 'text', dir: 'ltr', maxLength: 20 } as FieldDef, { name: 'effectiveOn', label: a.fEffective, kind: 'date' } as FieldDef]
        : []),
      { name: 'assetId', label: `${a.fFile} (PDF)`, kind: 'asset', assetKind: 'pdf' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  readonly validate = (d: Record<string, unknown>): string | null => (d['categoryId'] ? null : `${this.dict().admin.fCategory} — ${this.dict().admin.req}`);

  // Single-category screens (plans/reports) don't show a `categoryId`
  // FieldDef at all — folded in here so `buildBody()`'s allow-list still
  // includes the one resolved category id.
  readonly transform = (body: Record<string, unknown>): Record<string, unknown> => {
    if (this.categories().length === 1 && !body['categoryId']) return { ...body, categoryId: this.categories()[0].id };
    return body;
  };

  constructor() {
    this.api
      .list<PagedResult<AdminDocCategory>>('doc-categories', { limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.allCategories.set(res.data);
        for (const cat of this.categories()) this.load(cat.id);
      });
  }

  load(categoryId: string): void {
    this.api
      .list<PagedResult<AdminDocument>>('documents', { categoryId, limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.update((r) => ({ ...r, [categoryId]: res.data }));
        this.totals.update((t) => ({ ...t, [categoryId]: res.total }));
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ categoryId: this.categories()[0]?.id ?? '', titleAr: '', titleEn: '', year: '', version: '', effectiveOn: '', assetId: null, isPublished: false });
  }

  onEdit(row: AdminDocument): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    for (const cat of this.categories()) this.load(cat.id);
  }
}
