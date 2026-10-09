import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminPartner, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const FIELDS: FieldDef[] = [
  { name: 'nameAr', label: '', kind: 'text', required: true },
  { name: 'nameEn', label: '', kind: 'text', dir: 'ltr' },
  { name: 'briefAr', label: '', kind: 'textarea' },
  { name: 'briefEn', label: '', kind: 'textarea', dir: 'ltr' },
  { name: 'logoAssetId', label: '', kind: 'asset', assetKind: 'image' },
  { name: 'url', label: '', kind: 'text', dir: 'ltr', placeholder: 'https://' },
  { name: 'isPublished', label: '', kind: 'checkbox' },
];

const EMPTY: Partial<AdminPartner> = { nameAr: '', nameEn: '', briefAr: '', briefEn: '', logoAssetId: null, url: '', isPublished: true };

/** Plan B3's first kernel proof — the simplest kernel collection (no
 * filter, no sub-grouping, flat sort scope). */
@Component({
  selector: 'app-admin-partners',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #partners</span>
        <h1>{{ dict().admin.menu.partners }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor collection="partners" [fields]="fields" [draftInput]="editing()" [isNew]="isNew()" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="partners" [rows]="rows()" [total]="total()" [columns]="columns" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminPartnersComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#partners'));
  readonly rows = signal<AdminPartner[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly fields = FIELDS.map((f) => f);
  readonly columns: ColumnDef<AdminPartner>[] = [
    { label: this.dict().admin.fNameAr, value: (r) => r.nameAr, isPrimary: true },
    { label: this.dict().admin.fNameEn, value: (r) => r.nameEn ?? '—' },
    { label: this.dict().admin.fUrl, value: (r) => r.url ?? '—', mono: true },
  ];

  constructor() {
    this.fields.forEach((f) => (f.label = this.labelFor(f.name)));
    this.load();
  }

  private labelFor(name: string): string {
    const a = this.dict().admin;
    const map: Record<string, string> = { nameAr: a.fNameAr, nameEn: a.fNameEn, briefAr: a.fBriefAr, briefEn: a.fBriefEn, logoAssetId: a.fLogo, url: a.fUrl, isPublished: a.pub };
    return map[name] ?? name;
  }

  load(): void {
    this.api
      .list<PagedResult<AdminPartner>>('partners', { limit: 200 })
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

  onEdit(row: AdminPartner): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
