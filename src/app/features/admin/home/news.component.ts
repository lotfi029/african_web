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
import type { ColumnDef, FieldDef, ThumbnailDef, ValidationResult } from '../kernel/collection-config';
import { mintPreviewToken, newsPreviewHref } from '../kernel/preview-link';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { NewsCardComponent } from '../../../shared/ui/news-card/news-card.component';
import type { MediaAsset, NewsItem } from '../../../core/api-types.public';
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
  imports: [CollectionTableComponent, InlineEditorComponent, NewsCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .news-card-preview {
      display: grid;
      gap: 8px;
      max-width: 360px;
    }
  `,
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
      [validate]="validate"
      (previewClick)="preview(editing() ?? {})"
      (draftChange)="live.set($event)"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    >
      <!-- Doc 50 §2.6: the card exactly as the public site will show it. -->
      <div adm-editor-extra class="field full news-card-preview">
        <span class="lbl">{{ dict().admin.cardPreview }}</span>
        <app-news-card [item]="cardItem()" [preview]="true" />
      </div>
    </app-inline-editor>
    <div class="panel">
      <app-collection-table collection="news" [rows]="rows()" [total]="total()" [columns]="columns()" [thumbnail]="thumbnail" [publishable]="true" [sortable]="false" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminNewsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'news'));
  readonly rows = signal<AdminPost[]>([]);
  // C4 (docs/39 P2 item 12, review addition): the API caps every admin
  // list at 100 rows but always returns the real total — passed to
  // app-collection-table so it can show "showing first N of M" once a
  // collection actually grows past the cap.
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  private readonly assetLookup = inject(AssetLookupService);
  /** The editor's current draft, for the live card preview. */
  readonly live = signal<Record<string, unknown>>({});

  readonly thumbnail: ThumbnailDef<AdminPost> = {
    publicId: (r) => this.assetLookup.byId(r.coverAssetId)?.publicId,
    alt: () => '',
    kind: () => 'news',
  };

  readonly cardItem = computed<Pick<NewsItem, 'slug' | 'title' | 'excerpt' | 'publishedOn' | 'coverAsset'>>(() => {
    const d = this.live();
    const asset = this.assetLookup.byId(d['coverAssetId'] as string | null | undefined);
    return {
      slug: String(d['slug'] ?? ''),
      title: String(d['titleAr'] ?? ''),
      excerpt: (d['excerptAr'] as string | null) || null,
      publishedOn: String(d['publishedOn'] ?? ''),
      coverAsset: asset ? ({ id: asset.id, publicId: asset.publicId, kind: asset.kind, alt: asset.altAr ?? null, widthPx: null, heightPx: null } as unknown as MediaAsset) : null,
    };
  });

  /** Doc 49 §2: a post publishes only with a cover — caught here before the API's 409 PUBLISH_BLOCKED{field:'coverAssetId'}. */
  readonly validate = (d: Record<string, unknown>): ValidationResult =>
    d['isPublished'] && !d['coverAssetId'] ? { field: 'coverAssetId', message: this.dict().admin.coverToPublish } : null;

  readonly columns = computed<ColumnDef<AdminPost>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.fSumAr, value: (r) => r.excerptAr ?? '—' },
      { label: a.fDate, value: (r) => r.publishedOn, mono: true },
      { label: '★', value: (r) => (r.isFeatured ? '★' : '—') },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'publishedOn', label: a.fDate, kind: 'date', required: true },
      { name: 'coverAssetId', label: a.fThumb, kind: 'asset', assetKind: 'image', hint: a.coverHint },
      { name: 'excerptAr', label: a.fSumAr, kind: 'textarea', maxLength: 200, maxAdvisory: true, hint: a.excerptHint },
      { name: 'excerptEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', maxLength: 200, maxAdvisory: true, hint: a.excerptHint },
      { name: 'bodyAr', label: a.fBodyAr, kind: 'markdown', full: true },
      { name: 'bodyEn', label: a.fBodyEn, kind: 'markdown', dir: 'ltr', full: true },
      { name: 'isFeatured', label: a.fMainCard, kind: 'checkbox', hint: a.fMainCardHint },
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
    // AFRICA-PERF-2.6: the list may leave out long text; edit the full row.
    // If that read fails the list row still opens: buildBody never sends a
    // field the draft lacks, so nothing is erased.
    this.api.get<AdminPost>('news', row.id).subscribe({
      next: (full) => this.editing.set({ ...full }),
      error: () => this.editing.set({ ...row }),
    });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }

  /** Doc 50 §2.5: mints a preview token and opens the post's own page with it (noindex there). */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    const slug = draft['slug'] as string | undefined;
    if (!id || !slug) return;
    const tab = window.open('', '_blank');
    mintPreviewToken(this.api, 'posts', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = newsPreviewHref(this.localeSvc.locale(), slug, res.token);
          if (tab) {
            tab.opener = null;
            tab.location.href = url;
          } else {
            window.location.href = url;
          }
        },
        error: (err: ApiError) => {
          tab?.close();
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
