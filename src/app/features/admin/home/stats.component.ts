import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminStat, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const EMPTY: Partial<AdminStat> = { value: '', labelAr: '', labelEn: '', subAr: '', subEn: '', isPublished: true };

@Component({
  selector: 'app-admin-stats',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #stats</span>
        <h1>{{ dict().admin.menu.stats }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor collection="stats" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="stats" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminStatsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#stats'));
  readonly rows = signal<AdminStat[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly columns = computed<ColumnDef<AdminStat>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fLabel, value: (r) => r.labelAr, isPrimary: true },
      { label: a.fValue, value: (r) => r.value, mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'value', label: a.fValue, kind: 'text', dir: 'ltr', required: true },
      { name: 'labelAr', label: a.fLabelAr, kind: 'text', required: true, maxLength: 120 },
      { name: 'labelEn', label: a.fLabelEn, kind: 'text', dir: 'ltr', maxLength: 120 },
      { name: 'subAr', label: `${a.fSumAr}`, kind: 'text', maxLength: 191 },
      { name: 'subEn', label: `${a.fSumEn}`, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminStat>>('stats', { limit: 200 })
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

  onEdit(row: AdminStat): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
