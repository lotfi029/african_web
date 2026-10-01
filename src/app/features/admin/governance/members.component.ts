import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminBodyMember, AdminGovernanceBody, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef, ThumbnailDef } from '../kernel/collection-config';
import { AssetLookupService } from '../kernel/asset-lookup.service';

/** `admin/members?bodyId=` — one panel per governance body (assembly,
 * board), each fetched with a real `?bodyId=` filter (never a
 * client-side slice of one unfiltered list) and reorder scoped to that
 * body's own members only. Bodies themselves aren't a menu screen (no
 * `admin/bodies` CRUD entry in the page map) — just read here to build
 * the panels and the editor's `bodyId` select. */
@Component({
  selector: 'app-admin-members',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · {{ dict().gov['assembly-members'] }} / {{ dict().gov['board-members'] }}</span>
        <h1>{{ dict().admin.menu.members }}</h1>
      </div>
      <button type="button" class="btn btn-primary sm" [disabled]="!bodies().length" (click)="add()">+ {{ dict().admin.add }}</button>
    </div>
    <div class="adm-note warn">{{ dict().admin.pdplWarn }}</div>
    <app-inline-editor collection="members" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" [validate]="validate" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    @for (body of bodies(); track body.id) {
      <div class="panel">
        <h3>{{ body.nameAr }} <span class="pill ok">{{ rows()[body.id]?.length ?? 0 }}</span></h3>
        <app-collection-table collection="members" [rows]="rows()[body.id] ?? []" [total]="totals()[body.id]" [columns]="columns()" [thumbnail]="thumbnail" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load(body.id)" />
      </div>
    }
  `,
})
export class AdminMembersComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly bodies = signal<AdminGovernanceBody[]>([]);
  readonly rows = signal<Record<string, AdminBodyMember[]>>({});
  // C4 (docs/39 P2 item 12, review addition): the API caps every admin
  // list at 100 rows but always returns the real total, keyed by body id
  // the same way `rows` is (each panel's own list is loaded, and could in
  // principle be truncated, independently).
  readonly totals = signal<Record<string, number>>({});
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  private readonly assetLookup = inject(AssetLookupService);
  /** Doc 50 §1.3: the photo, or the person tile. */
  readonly thumbnail: ThumbnailDef<AdminBodyMember> = {
    publicId: (r) => this.assetLookup.byId(r.photoAssetId)?.publicId,
    alt: () => '',
    kind: () => 'person',
  };

  readonly columns = computed<ColumnDef<AdminBodyMember>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fName, value: (r) => r.nameAr, isPrimary: true },
      { label: a.fRoleAr, value: (r) => r.roleAr },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'bodyId', label: a.fBody, kind: 'select', required: true, options: this.bodies().map((b) => ({ value: b.id, label: b.nameAr })) },
      { name: 'nameAr', label: a.fNameAr, kind: 'text', required: true },
      { name: 'nameEn', label: a.fNameEn, kind: 'text', dir: 'ltr' },
      { name: 'roleAr', label: a.fRoleAr, kind: 'text', required: true },
      { name: 'roleEn', label: a.fRoleEn, kind: 'text', dir: 'ltr' },
      { name: 'termFromYear', label: a.fTerm, kind: 'text', dir: 'ltr' },
      { name: 'photoAssetId', label: a.fPhoto, kind: 'asset', assetKind: 'image' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  readonly validate = (d: Record<string, unknown>): string | null => (d['bodyId'] ? null : `${this.dict().admin.fBody} — ${this.dict().admin.req}`);

  constructor() {
    this.api
      .list<PagedResult<AdminGovernanceBody>>('bodies', { limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.bodies.set(res.data);
        for (const body of res.data) this.load(body.id);
      });
  }

  load(bodyId: string): void {
    this.api
      .list<PagedResult<AdminBodyMember>>('members', { bodyId, limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.update((r) => ({ ...r, [bodyId]: res.data }));
        this.totals.update((t) => ({ ...t, [bodyId]: res.total }));
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ bodyId: this.bodies()[0]?.id ?? '', nameAr: '', nameEn: '', roleAr: '', roleEn: '', termFromYear: '', photoAssetId: null, isPublished: true });
  }

  onEdit(row: AdminBodyMember): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    for (const body of this.bodies()) this.load(body.id);
  }
}
