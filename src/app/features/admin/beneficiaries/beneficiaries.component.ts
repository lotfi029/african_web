import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminBeneficiaryPost, AdminLanguage, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { mintPreviewToken } from '../kernel/preview-link';
import { publicPageHref } from '../kernel/public-page-link';
import { AttachmentsPanelComponent } from './attachments-panel.component';

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = (): Record<string, unknown> => ({
  titleAr: '',
  titleEn: '',
  personNameAr: '',
  personNameEn: '',
  personRoleAr: '',
  personRoleEn: '',
  countryAr: '',
  countryEn: '',
  programmeAr: '',
  programmeEn: '',
  rating: '',
  languageCode: '',
  publishedOn: today(),
  isFeatured: false,
  coverAssetId: null,
  excerptAr: '',
  excerptEn: '',
  bodyAr: '',
  bodyEn: '',
  isPublished: false,
});

/**
 * docs/42 §5.5: `rating` and `languageCode` are <select>s, and a <select>
 * speaks strings — '' for "none", '3' for 3. The API's zod schema wants
 * `null` or an integer (rating) and `null` or a code (languageCode).
 * `rating` is deliberately not the kernel's `number` kind: buildBody()
 * turns an empty number into `undefined`, a PATCH then omits the key, and a
 * rating could never be cleared. One transform, for both selects.
 */
export function normalizeSelects(body: Record<string, unknown>): Record<string, unknown> {
  const out = { ...body };
  if ('rating' in out) {
    const raw = out['rating'];
    const n = raw === '' || raw === null || raw === undefined ? null : Number(raw);
    out['rating'] = n !== null && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  }
  if ('languageCode' in out) {
    const code = out['languageCode'];
    out['languageCode'] = typeof code === 'string' && code.trim() ? code.trim() : null;
  }
  return out;
}

/** The reverse, for a row going into the editor: the selects' string values. */
export function toDraft(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    rating: row['rating'] === null || row['rating'] === undefined ? '' : String(row['rating']),
    languageCode: (row['languageCode'] as string | null) ?? '',
  };
}

/**
 * `admin/beneficiaries` (docs/42 §5.5), modelled on home/news.component.ts.
 * Publishable, not sortable (newest first by publishedOn). The kernel's
 * `q` search covers title, person name, excerpt and body.
 *
 * Unlike every other screen, the editor stays open after a *new* post's
 * first save: attachments hang off the post's id, so the panel below the
 * fields only appears once there is one. The saved row comes back through
 * inline-editor's `saved` output and becomes the draft being edited.
 */
@Component({
  selector: 'app-admin-beneficiaries',
  imports: [CollectionTableComponent, InlineEditorComponent, AttachmentsPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /beneficiaries</span>
        <h1>{{ dict().admin.menu.beneficiaries }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="beneficiaries"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [transform]="normalize"
      [previewLabel]="!isNew() ? dict().admin.preview : null"
      (previewClick)="preview(editing() ?? {})"
      (saved)="onSaved($event)"
      (cancelled)="closeEditor()"
    >
      <app-adm-attachments adm-editor-extra [postId]="isNew() ? null : editingId()" />
    </app-inline-editor>
    <div class="panel">
      <app-collection-table collection="beneficiaries" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="false" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminBeneficiariesComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'beneficiaries'));
  readonly rows = signal<AdminBeneficiaryPost[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  readonly editingId = computed(() => (this.editing()?.['id'] as string | undefined) ?? null);
  readonly languages = signal<AdminLanguage[]>([]);
  readonly normalize = normalizeSelects;

  readonly columns = computed<ColumnDef<AdminBeneficiaryPost>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true, secondary: (r) => r.personNameAr },
      { label: a.fDate, value: (r) => r.publishedOn, mono: true },
      { label: '★', value: (r) => (r.isFeatured ? '★' : '—') },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const langOptions = [{ value: '', label: '—' }, ...this.languages().map((l) => ({ value: l.code, label: `${l.nativeName} (${l.code})` }))];
    const ratingOptions = [{ value: '', label: '—' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: '★'.repeat(n) }))];
    const fields: FieldDef[] = [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'personNameAr', label: a.fPersonNameAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'personNameEn', label: a.fPersonNameEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'personRoleAr', label: a.fPersonRoleAr, kind: 'text', hint: a.fPersonRoleHint, maxLength: 191 },
      { name: 'personRoleEn', label: a.fPersonRoleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'countryAr', label: a.fCountryAr, kind: 'text', maxLength: 191 },
      { name: 'countryEn', label: a.fCountryEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'programmeAr', label: a.fProgrammeAr, kind: 'text', maxLength: 191 },
      { name: 'programmeEn', label: a.fProgrammeEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'rating', label: a.fRating, kind: 'select', options: ratingOptions },
      { name: 'languageCode', label: a.fContentLang, kind: 'select', options: langOptions },
      { name: 'publishedOn', label: a.fDate, kind: 'date', required: true },
      { name: 'coverAssetId', label: a.fCover, kind: 'asset', assetKind: 'image' },
      { name: 'isFeatured', label: a.fFeatured, kind: 'checkbox' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
      { name: 'excerptAr', label: a.fSumAr, kind: 'textarea', hint: a.fExcerptHint },
      { name: 'excerptEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', hint: a.fExcerptHint },
      { name: 'bodyAr', label: a.fPostBodyAr, kind: 'markdown', full: true, maxLength: 100000 },
      { name: 'bodyEn', label: a.fPostBodyEn, kind: 'markdown', dir: 'ltr', full: true, maxLength: 100000 },
    ];
    // The slug is generated by the API on create; editable afterwards.
    if (!this.isNew()) fields.push({ name: 'slug', label: a.fSlug, kind: 'text', dir: 'ltr', hint: a.fSlugHint, required: true });
    return fields;
  });

  constructor() {
    this.load();
    this.api
      .list<PagedResult<AdminLanguage>>('languages', { limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.languages.set(res.data), error: () => {} });
  }

  load(): void {
    this.api
      .list<PagedResult<AdminBeneficiaryPost>>('beneficiaries', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set(EMPTY());
  }

  onEdit(row: AdminBeneficiaryPost): void {
    this.isNew.set(false);
    // AFRICA-PERF-2.6: the list may leave out long text; edit the full row.
    // If that read fails the list row still opens: buildBody never sends a
    // field the draft lacks, so nothing is erased.
    this.api.get<AdminBeneficiaryPost>('beneficiaries', row.id).subscribe({
      next: (full) => this.editing.set(toDraft({ ...full })),
      error: () => this.editing.set(toDraft({ ...row })),
    });
  }

  /** A new post stays open on its saved row, so attachments can be added
   * straight away; an edit closes as on every other screen. */
  onSaved(row: Record<string, unknown>): void {
    this.load();
    if (this.isNew() && row['id']) {
      this.isNew.set(false);
      this.editing.set(toDraft(row));
      return;
    }
    this.editing.set(null);
  }

  closeEditor(): void {
    this.editing.set(null);
    this.load();
  }

  /** Mints a preview token and opens the draft on the public site. */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    const slug = draft['slug'] as string | undefined;
    if (!id || !slug) return;
    const tab = window.open('', '_blank');
    mintPreviewToken(this.api, 'beneficiary_posts', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = `${publicPageHref(this.localeSvc.locale(), 'beneficiaries')}/${encodeURIComponent(slug)}?preview=${encodeURIComponent(res.token)}`;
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
