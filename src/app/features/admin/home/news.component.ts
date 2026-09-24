import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminPost, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { mintPreviewToken } from '../kernel/preview-link';
import { publicPageHref } from '../kernel/public-page-link';

const EMPTY: Partial<AdminPost> = {
  titleAr: '',
  titleEn: '',
  excerptAr: '',
  excerptEn: '',
  bodyAr: '',
  bodyEn: '',
  coverAssetId: null,
  publishedOn: new Date().toISOString().slice(0, 10),
  isPublished: false,
};

/** Publishable, NOT sortable — newest-first by `publishedOn`, no drag
 * handle (ground truth, confirmed: no admin_newsCreateDto/UpdateDto in
 * the reorder-capable set). `sortable` is left `false` on the table. */
@Component({
  selector: 'app-admin-news',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #news</span>
        <h1>{{ dict().admin.menu.news }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="news"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [previewLabel]="!isNew() ? dict().admin.preview : null"
      (previewClick)="preview(editing() ?? {})"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    />
    <div class="panel">
      <app-collection-table collection="news" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="false" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminNewsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#news'));
  readonly rows = signal<AdminPost[]>([]);
  // C4 (docs/39 P2 item 12, review addition): the API caps every admin
  // list at 100 rows but always returns the real total — passed to
  // app-collection-table so it can show "showing first N of M" once a
  // collection actually grows past the cap.
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly columns = computed<ColumnDef<AdminPost>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.fSumAr, value: (r) => r.excerptAr ?? '—' },
      { label: a.fDate, value: (r) => r.publishedOn, mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr' },
      { name: 'publishedOn', label: a.fDate, kind: 'date', required: true },
      { name: 'coverAssetId', label: a.fThumb, kind: 'asset', assetKind: 'image' },
      { name: 'excerptAr', label: a.fSumAr, kind: 'textarea' },
      { name: 'excerptEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr' },
      { name: 'bodyAr', label: a.fBodyAr, kind: 'markdown', full: true },
      { name: 'bodyEn', label: a.fBodyEn, kind: 'markdown', dir: 'ltr', full: true },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminPost>>('news', { limit: 200 })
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

  onEdit(row: AdminPost): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }

  /** Mints a real preview token (plan B6). The public site has no
   * dedicated single-article route (news opens in a dialog fed from the
   * already-fetched home list — Session A) for a token to attach to, so
   * this surfaces the token itself rather than a broken link — see
   * kernel/preview-link.ts's doc comment for the full picture. */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    if (!id) return;
    mintPreviewToken(this.api, 'posts', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.toast.show(`${res.token.slice(0, 12)}… (${Math.round(res.expiresInSeconds / 60)}m)`),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
