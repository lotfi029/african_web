import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminAboutItem, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

/** `about-items?kind=feature` — the other filtered panel of the same
 * kernel collection `about.component.ts` uses for goal/mission/value. */
@Component({
  selector: 'app-admin-features',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #features</span>
        <h1>{{ dict().admin.menu.features }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor collection="about-items" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" [transform]="transform" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="about-items" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminFeaturesComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#features'));
  readonly rows = signal<AdminAboutItem[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  readonly transform = (body: Record<string, unknown>) => ({ ...body, kind: 'feature' });

  readonly columns = computed<ColumnDef<AdminAboutItem>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.fBodyAr, value: (r) => r.bodyAr ?? '—' },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'bodyAr', label: a.fBodyAr, kind: 'textarea', full: true },
      { name: 'bodyEn', label: a.fBodyEn, kind: 'textarea', dir: 'ltr', full: true },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminAboutItem>>('about-items', { kind: 'feature', limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ titleAr: '', titleEn: '', bodyAr: '', bodyEn: '', isPublished: true });
  }

  onEdit(row: AdminAboutItem): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
