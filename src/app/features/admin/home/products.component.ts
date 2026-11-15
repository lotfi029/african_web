import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminProduct, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const EMPTY: Partial<AdminProduct> = { titleAr: '', titleEn: '', summaryAr: '', summaryEn: '', linkUrl: '', imageAssetId: null, isPublished: false };

/** Mirrors the API's linkUrl rule (products DTO): an http(s) URL or a site path with a single leading "/". */
const LINK_RE = /^(https?:\/\/\S+|\/(?!\/)\S*)$/i;

@Component({
  selector: 'app-admin-products',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #products</span>
        <h1>{{ dict().admin.menu.products }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor collection="products" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" [validate]="validate" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="products" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminProductsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#products'));
  readonly rows = signal<AdminProduct[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly columns = computed<ColumnDef<AdminProduct>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.wf.fLink, value: (r) => r.linkUrl || '—', mono: true },
      { label: '★', value: (r) => (r.isFeatured ? '★' : '—') },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'linkUrl', label: a.wf.fLink, kind: 'text', dir: 'ltr', hint: a.wf.fLinkHint, full: true, maxLength: 2048 },
      { name: 'imageAssetId', label: a.fThumb, kind: 'asset', assetKind: 'image' },
      { name: 'summaryAr', label: a.fSumAr, kind: 'textarea' },
      { name: 'summaryEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr' },
      { name: 'isFeatured', label: a.fMainCard, kind: 'checkbox', hint: a.fMainCardHint },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  readonly validate = (d: Record<string, unknown>) => {
    const link = String(d['linkUrl'] ?? '').trim();
    return link && !LINK_RE.test(link) ? { field: 'linkUrl', message: this.dict().admin.wf.badLink } : null;
  };

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminProduct>>('products', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ ...EMPTY });
  }

  onEdit(row: AdminProduct): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
