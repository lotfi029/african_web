import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminLanguage, AdminLibraryDocument, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef, ThumbnailDef, ValidationResult } from '../kernel/collection-config';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { publicPageHref } from '../kernel/public-page-link';

type DocType = 'book' | 'file';

/** Mirrors the API's externalUrl rule: an http(s) URL or a site path with a single leading "/". */
const LINK_RE = /^(https?:\/\/\S+|\/(?!\/)\S*)$/i;

/**
 * API 021: the library's «الكتب» and «الملفات» — one screen for both
 * (`data.docType` in admin.routes.ts), over `admin/library-documents?type=`.
 * A document is an uploaded PDF or an external link; the API refuses to
 * publish one with neither, and this screen says so before sending.
 */
@Component({
  selector: 'app-admin-library-documents-screen',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /library/{{ slug() }}/</span>
        <h1>{{ dict().admin.menu[slug()] }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="library-documents"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [transform]="transform"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    />
    <div class="panel">
      <app-collection-table collection="library-documents" [rows]="rows()" [total]="total()" [columns]="columns()" [thumbnail]="thumbnail" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminLibraryDocumentsScreenComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetLookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;
  readonly type = toSignal(this.route.data.pipe(map((d) => d['docType'] as DocType)), { initialValue: 'book' as DocType });
  readonly slug = computed(() => (this.type() === 'book' ? 'books' : 'files') as 'books' | 'files');
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), `library/${this.slug()}`));

  readonly rows = signal<AdminLibraryDocument[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly languages = signal<AdminLanguage[]>([]);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly thumbnail: ThumbnailDef<AdminLibraryDocument> = {
    publicId: (r) => this.assetLookup.byId(r.coverAssetId)?.publicId,
    alt: (r) => r.titleAr,
    kind: () => 'pdf',
  };

  readonly columns = computed<ColumnDef<AdminLibraryDocument>[]>(() => {
    const a = this.dict().admin;
    const cols: ColumnDef<AdminLibraryDocument>[] = [{ label: a.fTitleAr, value: (r) => r.titleAr, secondary: (r) => r.titleEn, isPrimary: true }];
    if (this.type() === 'book') cols.push({ label: a.libDocs.fAuthorAr, value: (r) => r.authorAr ?? '—' });
    cols.push({ label: a.libDocs.target, value: (r) => (r.fileAssetId ? 'PDF' : r.externalUrl || '—'), mono: true });
    return cols;
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const d = a.libDocs;
    const langOptions = [{ value: '', label: '—' }, ...this.languages().map((l) => ({ value: l.code, label: `${l.nameAr} · ${l.nativeName}` }))];
    const fields: FieldDef[] = [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
    ];
    if (this.type() === 'book') {
      fields.push(
        { name: 'authorAr', label: d.fAuthorAr, kind: 'text', maxLength: 191 },
        { name: 'authorEn', label: d.fAuthorEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      );
    }
    fields.push(
      { name: 'languageCode', label: a.fLang, kind: 'select', options: langOptions },
      { name: 'coverAssetId', label: a.fCover, kind: 'asset', assetKind: 'image' },
      { name: 'fileAssetId', label: d.fPdf, kind: 'asset', assetKind: 'pdf' },
      { name: 'externalUrl', label: d.fExternal, kind: 'text', dir: 'ltr', hint: d.fExternalHint, full: true, maxLength: 2048 },
      { name: 'descriptionAr', label: a.fSumAr, kind: 'textarea', full: true },
      { name: 'descriptionEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', full: true },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    );
    return fields;
  });

  readonly validate = (d: Record<string, unknown>): ValidationResult => {
    const a = this.dict().admin;
    const link = String(d['externalUrl'] ?? '').trim();
    if (link && !LINK_RE.test(link)) return { field: 'externalUrl', message: a.wf.badLink };
    if (d['isPublished'] && !d['fileAssetId'] && !link) return { field: 'externalUrl', message: a.libDocs.needTarget };
    return null;
  };

  // `type` is fixed per screen, never a form field (same as library-screen.component.ts).
  // An empty language select means "none": the API takes null, not "".
  readonly transform = (body: Record<string, unknown>): Record<string, unknown> => ({
    ...body,
    type: this.type(),
    languageCode: body['languageCode'] || null,
  });

  constructor() {
    this.assetLookup.ensureLoaded();
    this.api
      .list<PagedResult<AdminLanguage>>('languages', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.languages.set(res.data));
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminLibraryDocument>>('library-documents', { type: this.type(), limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({
      type: this.type(),
      titleAr: '',
      titleEn: '',
      authorAr: '',
      authorEn: '',
      languageCode: '',
      coverAssetId: null,
      fileAssetId: null,
      externalUrl: '',
      descriptionAr: '',
      descriptionEn: '',
      isPublished: false,
    });
  }

  onEdit(row: AdminLibraryDocument): void {
    this.isNew.set(false);
    this.editing.set({ ...row, languageCode: row.languageCode ?? '' });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
