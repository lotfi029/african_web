import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminAboutItem, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

// 'vision' (API 022): the /about/vision page — the first row is its headline statement, the rest its pillars.
type Kind = 'vision' | 'goal' | 'mission' | 'value';
const KINDS: Kind[] = ['vision', 'goal', 'mission', 'value'];

/** `about-items?kind=` (screen -> endpoint map): one kernel collection,
 * three kind-filtered panels — `mission`/`value` unsortable-by-drag in
 * the prototype too (only `value` got an "add" button there), but here
 * all three are equally full kernel panels since the API doesn't
 * distinguish them. Each panel fetches its own `?kind=` slice (not a
 * client-side filter of one unfiltered list) so B4's filtered-total
 * assertion is real per panel, not simulated. */
@Component({
  selector: 'app-admin-about',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /about/</span>
        <h1>{{ dict().admin.menu.about }}</h1>
      </div>
      <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
    </div>
    <app-inline-editor collection="about-items" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" [transform]="transformFor(editing())" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    @for (kind of kinds; track kind) {
      <div class="panel">
        <h3>
          {{ dict().aboutKinds[kind] }}
          <span class="pill ok">{{ rows()[kind].length }}</span>
          <button type="button" class="btn btn-quiet xs" (click)="add(kind)">+ {{ dict().admin.add }}</button>
        </h3>
        <app-collection-table [collection]="'about-items'" [rows]="rows()[kind]" [total]="totals()[kind]" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load(kind)" />
      </div>
    }
  `,
})
export class AdminAboutComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'about'));
  readonly kinds = KINDS;
  readonly rows = signal<Record<Kind, AdminAboutItem[]>>({ vision: [], goal: [], mission: [], value: [] });
  readonly totals = signal<Partial<Record<Kind, number>>>({});
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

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
    for (const kind of KINDS) this.load(kind);
  }

  load(kind: Kind): void {
    this.api
      .list<PagedResult<AdminAboutItem>>('about-items', { kind, limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.update((r) => ({ ...r, [kind]: res.data }));
        this.totals.update((t) => ({ ...t, [kind]: res.total }));
      });
  }

  add(kind: Kind): void {
    this.isNew.set(true);
    this.editing.set({ kind, titleAr: '', titleEn: '', bodyAr: '', bodyEn: '', isPublished: true });
  }

  onEdit(row: AdminAboutItem): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  // `kind` is fixed per panel/row, never a user-editable field — folded
  // into the body here rather than as a FieldDef (same reasoning as
  // library-screen.component.ts's `type`).
  transformFor(draft: Record<string, unknown> | null): (body: Record<string, unknown>) => Record<string, unknown> {
    const kind = draft?.['kind'];
    return (body) => ({ ...body, kind });
  }

  onSaved(): void {
    const kind = this.editing()?.['kind'] as Kind | undefined;
    this.editing.set(null);
    if (kind) this.load(kind);
    else for (const k of KINDS) this.load(k);
  }
}
