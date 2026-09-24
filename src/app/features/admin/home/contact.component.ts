import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminChannel, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const EMPTY: Partial<AdminChannel> = { type: 'social', labelAr: '', labelEn: '', value: '', url: '', iconAssetId: null, isPublished: true };

@Component({
  selector: 'app-admin-contact',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #contact</span>
        <h1>{{ dict().admin.menu.contact }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor collection="channels" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="channels" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminContactComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#contact'));
  readonly rows = signal<AdminChannel[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly columns = computed<ColumnDef<AdminChannel>[]>(() => {
    const a = this.dict().admin;
    const chanTypes = this.dict().chanTypes as Record<string, string>;
    return [
      { label: a.fLabel, value: (r) => r.labelAr, isPrimary: true },
      { label: a.fKind, value: (r) => chanTypes[r.type] ?? r.type },
      { label: a.fValue, value: (r) => r.value ?? '—', mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const chanTypes = this.dict().chanTypes;
    return [
      { name: 'type', label: a.fKind, kind: 'select', required: true, options: Object.entries(chanTypes).map(([value, label]) => ({ value, label })) },
      { name: 'labelAr', label: a.fLabelAr, kind: 'text', required: true },
      { name: 'labelEn', label: a.fLabelEn, kind: 'text', dir: 'ltr' },
      { name: 'value', label: a.fValue, kind: 'text', full: true },
      { name: 'url', label: a.fUrl, kind: 'text', dir: 'ltr', placeholder: 'https://', full: true },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminChannel>>('channels', { limit: 200 })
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

  onEdit(row: AdminChannel): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
