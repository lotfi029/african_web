import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLicence, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import type { ColumnDef, FieldDef, RowActionDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

/**
 * Doc 46 F4: `admin/licences` (group الحوكمة) on the kernel, like
 * Beneficiaries. «اجعله الأساسي» is a row action (`PATCH /:id/primary`,
 * which also writes the number and issuer through to site settings); the
 * primary row can't be deleted or un-marked, so its Delete is disabled with
 * the reason as a tooltip. A PDF picked or uploaded for the document gets its
 * first-page preview from the asset picker (doc 46 C3).
 */
@Component({
  selector: 'app-admin-licences',
  imports: [CollectionTableComponent, InlineEditorComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /governance/licensing/</span>
        <h1>{{ dict().admin.menu.licences }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.f46.addLicence }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <!-- Doc 50 §4 (ta3lom parity). -->
    <p class="adm-note">{{ dict().admin.f46.firstPrimaryHint }}</p>
    <app-inline-editor
      collection="licences"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [previewLabel]="null"
      [transform]="transform"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    />
    <div class="panel">
      <app-collection-table
        collection="licences"
        [rows]="rows()"
        [total]="total()"
        [columns]="columns()"
        [publishable]="true"
        [sortable]="true"
        [rowActions]="rowActions()"
        [deleteBlocked]="deleteBlocked"
        (edit)="onEdit($event)"
        (changed)="load()"
      />
    </div>
    <!-- Doc 50 §4: changing the primary licence changes the footer and the page head, so it asks first. -->
    <app-dialog [open]="primaryTarget() !== null" [heading]="dict().admin.f46.primaryConfirmT" (close)="primaryTarget.set(null)">
      <p>{{ dict().admin.f46.primaryConfirmP }}</p>
      @if (primaryTarget(); as t) {
        <p class="mt-10 fw-600">{{ t.titleAr }} — <span dir="ltr">{{ t.number }}</span></p>
      }
      <div class="row mt-18">
        <button type="button" class="btn btn-primary sm" (click)="confirmPrimary()">{{ dict().admin.f46.makePrimary }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="primaryTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminLicencesComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetLookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'governance/licensing'));

  readonly rows = signal<AdminLicence[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  /** Doc 50 §4 (ta3lom parity): the first licence added is the primary one — the API doesn't infer it, so the form says so. */
  readonly transform = (body: Record<string, unknown>): Record<string, unknown> => (this.isNew() && !this.rows().length ? { ...body, isPrimary: true } : body);
  /** The row waiting for "make primary" confirmation. */
  readonly primaryTarget = signal<AdminLicence | null>(null);

  readonly columns = computed<ColumnDef<AdminLicence>[]>(() => {
    const a = this.dict().admin;
    const f = a.f46;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, secondary: (r) => r.titleEn, isPrimary: true, badge: (r) => (r.isPrimary ? f.primary : null) },
      { label: f.licNumber, value: (r) => r.number, mono: true },
      { label: f.issuedOn, value: (r) => r.issuedOn ?? '—', mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const f = a.f46;
    return [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'number', label: f.licNumber, kind: 'text', dir: 'ltr', required: true, maxLength: 60 },
      { name: 'issuerAr', label: f.issuerAr, kind: 'text', maxLength: 191 },
      { name: 'issuerEn', label: f.issuerEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'issuedOn', label: f.issuedOn, kind: 'date' },
      { name: 'expiresOn', label: f.expiresOn, kind: 'date' },
      { name: 'assetId', label: f.doc, kind: 'asset' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  readonly rowActions = computed<RowActionDef<AdminLicence>[]>(() => [
    { label: this.dict().admin.f46.makePrimary, hidden: (r) => r.isPrimary, run: (r) => this.primaryTarget.set(r) },
  ]);

  readonly deleteBlocked = (row: AdminLicence): string | null => (row.isPrimary ? this.dict().admin.f46.primaryLocked : null);

  constructor() {
    this.assetLookup.ensureLoaded();
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminLicence>>('licences', { limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ titleAr: '', titleEn: '', number: '', issuerAr: '', issuerEn: '', issuedOn: '', expiresOn: '', assetId: null, isPublished: false });
  }

  onEdit(row: AdminLicence): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }

  confirmPrimary(): void {
    const row = this.primaryTarget();
    this.primaryTarget.set(null);
    if (row) this.makePrimary(row);
  }

  makePrimary(row: AdminLicence): void {
    this.api
      .raw<AdminLicence>('patch', `/licences/${row.id}/primary`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(this.dict().admin.f46.primaryDone);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
