import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminBodyMember, AdminOrgPosition, PagedResult } from '../../../core/api-types.admin';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { OrgChartComponent } from '../../../shared/ui/org-chart/org-chart.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { FieldDef, ValidationResult } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';
import { ORG_MAX_DEPTH, depthOf, flattenTree, parentOptions, pickName, previewForest, subtreeHeight } from './org-tree';

interface Usage {
  entity: string;
  id: string;
  label: string;
}

/**
 * 018 «الهيكل التنظيمي» (group الحوكمة), ported from ta3lom's job-titles
 * screen: the positions as an indented tree — a top-level position,
 * «إضافة تابع» on any row, edit, move up/down among its siblings, delete
 * (refused while sub-positions or members point at it, with the list) —
 * next to a live preview drawn by the same chart as the public page, built
 * with the same rules as `GET /org-chart`. The preview follows the open
 * editor's draft too, so a change shows before it is saved.
 */
@Component({
  selector: 'app-admin-org-chart',
  imports: [InlineEditorComponent, DialogComponent, IconComponent, OrgChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .org-grid{display:grid;gap:18px;align-items:start}
    @media(min-width:1280px){.org-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
    .org-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
    .org-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;border:1px solid var(--line);border-radius:var(--r);background:var(--surface);padding:10px 12px}
    .org-row .who{flex:1 1 10rem;min-width:0;display:flex;flex-direction:column}
    .org-row .who b{color:var(--heading);overflow-wrap:anywhere}
    .org-row .who small{color:var(--text-2);font-size:.82rem}
    .org-row .acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    .org-row .acts .btn{min-width:36px}
    .usages{margin:8px 0 0;padding-inline-start:20px}
  `,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /about/org-structure/</span>
        <h1>{{ dict().admin.menu.orgChart }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" [disabled]="busy()" (click)="add(null)">+ {{ org().addRoot }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <p class="adm-note">{{ org().note }}</p>
    <app-inline-editor
      collection="org-positions"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [previewLabel]="null"
      (draftChange)="draft.set($event)"
      (saved)="onSaved()"
      (cancelled)="closeEditor()"
    />
    @if (usages(); as u) {
      <div class="adm-note warn" role="alert" data-testid="org-in-use">
        <b>{{ org().inUse.replace('{name}', usageTitle()) }}</b>
        <ul class="usages">
          @for (x of u; track x.entity + x.id) {
            <li>{{ x.entity === 'body_members' ? org().usageMember : org().usagePosition }}: <bdi>{{ x.label }}</bdi></li>
          }
        </ul>
      </div>
    }
    <div class="org-grid">
      <section class="panel" aria-labelledby="org-tree-h">
        <h3 id="org-tree-h">{{ org().tree }} <span class="pill ok">{{ rows().length }}</span></h3>
        @if (loadError()) {
          <p class="adm-note warn">{{ dict().govPage.hubError }}</p>
        } @else if (!rows().length) {
          <p class="muted">{{ org().empty }}</p>
        } @else {
          <ol class="org-rows" data-testid="org-rows">
            @for (item of tree(); track item.row.id) {
              <li class="org-row" [style.margin-inline-start.rem]="item.depth * 1.5" [attr.data-row]="item.row.id">
                <div class="who">
                  <b dir="auto">{{ item.row.nameAr }}</b>
                  <small>
                    @if (!item.row.isPublished) {
                      {{ org().hidden }} ·
                    }
                    {{ org().holders.replace('{n}', '' + holderCount(item.row.id)) }}
                  </small>
                </div>
                <div class="acts">
                  <button
                    type="button"
                    class="btn btn-quiet xs"
                    [disabled]="busy() || item.depth + 1 >= maxDepth"
                    [attr.title]="item.depth + 1 >= maxDepth ? org().depthLimit : null"
                    [attr.aria-label]="org().addChildTo.replace('{name}', item.row.nameAr)"
                    (click)="add(item.row)"
                  >
                    + {{ org().addChild }}
                  </button>
                  <button type="button" class="btn btn-quiet xs" [disabled]="busy() || !canMove(item.row, -1)" [attr.aria-label]="org().up + ': ' + item.row.nameAr" (click)="move(item.row, -1)">↑</button>
                  <button type="button" class="btn btn-quiet xs" [disabled]="busy() || !canMove(item.row, 1)" [attr.aria-label]="org().down + ': ' + item.row.nameAr" (click)="move(item.row, 1)">↓</button>
                  <button type="button" class="btn btn-quiet xs" [disabled]="busy()" [attr.aria-label]="org().edit + ': ' + item.row.nameAr" (click)="edit(item.row)"><app-icon name="edit" /></button>
                  <button type="button" class="btn btn-danger xs" [disabled]="busy()" [attr.aria-label]="org().del + ': ' + item.row.nameAr" (click)="deleteTarget.set(item.row)"><app-icon name="trash" /></button>
                </div>
              </li>
            }
          </ol>
        }
        <p class="sr" aria-live="polite">{{ announce() }}</p>
      </section>
      <section class="panel" aria-labelledby="org-preview-h">
        <h3 id="org-preview-h">{{ org().preview }}</h3>
        <p class="muted">{{ org().previewNote }}</p>
        @if (preview().length) {
          <app-org-chart [nodes]="preview()" />
        } @else {
          <p class="muted">{{ org().previewEmpty }}</p>
        }
      </section>
    </div>
    <app-dialog [open]="deleteTarget() !== null" [heading]="dict().admin.confirmT" (close)="deleteTarget.set(null)">
      <p>{{ dict().admin.confirmP }}</p>
      @if (deleteTarget(); as t) {
        <p class="mt-10 fw-600">{{ t.nameAr }}</p>
      }
      <div class="row mt-18">
        <button type="button" class="btn btn-danger sm" (click)="confirmDelete()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="deleteTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminOrgChartComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly org = computed(() => this.dict().admin.org);
  readonly maxDepth = ORG_MAX_DEPTH;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'about/org-structure'));

  readonly rows = signal<AdminOrgPosition[]>([]);
  private readonly members = signal<AdminBodyMember[]>([]);
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly announce = signal('');
  readonly usages = signal<Usage[] | null>(null);
  readonly usageTitle = signal('');
  readonly deleteTarget = signal<AdminOrgPosition | null>(null);

  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  /** The open editor's current draft — the preview shows it before it is saved. */
  readonly draft = signal<Record<string, unknown> | null>(null);

  readonly tree = computed(() => flattenTree(this.rows()));

  /** The rows with the open draft applied (a new position added, an edited one replaced). */
  private readonly withDraft = computed<AdminOrgPosition[]>(() => {
    const d = this.draft() ?? this.editing();
    const rows = this.rows();
    if (!d) return rows;
    const parentId = d['parentId'] ? String(d['parentId']) : null;
    const patch = {
      nameAr: String(d['nameAr'] ?? '').trim() || '…',
      nameEn: (d['nameEn'] as string | null) || null,
      parentId,
      tone: (d['tone'] as AdminOrgPosition['tone']) || 'auto',
      showHolders: d['showHolders'] !== false,
      isPublished: d['isPublished'] !== false,
    };
    const id = d['id'] as string | undefined;
    if (id) return rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
    const last = Math.max(0, ...rows.filter((r) => r.parentId === parentId).map((r) => r.sortOrder));
    return [...rows, { id: 'draft', sortOrder: last + 1, createdAt: '', updatedAt: '', ...patch }];
  });

  readonly preview = computed(() => previewForest(this.withDraft(), this.members(), this.localeSvc.locale() === 'en' ? 'en' : 'ar'));

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const o = a.org;
    const editingId = (this.editing()?.['id'] as string | undefined) ?? null;
    return [
      { name: 'nameAr', label: o.fName, kind: 'text', required: true, maxLength: 190 },
      { name: 'nameEn', label: o.fNameEn, kind: 'text', dir: 'ltr', maxLength: 190 },
      { name: 'parentId', label: o.fParent, kind: 'select', hint: o.parentHint, options: [{ value: '', label: o.top }, ...parentOptions(this.rows(), editingId, 'ar')] },
      {
        name: 'tone',
        label: o.fTone,
        kind: 'select',
        options: (['auto', 'neutral', 'sky', 'green', 'brand'] as const).map((t) => ({ value: t, label: o.tones[t] })),
      },
      { name: 'showHolders', label: o.fShowHolders, kind: 'checkbox' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  /** The API's depth rule, checked before saving: the moved branch must still fit in five levels. */
  readonly validate = (d: Record<string, unknown>): ValidationResult => {
    const parentId = d['parentId'] ? String(d['parentId']) : null;
    if (!parentId) return null;
    const id = d['id'] as string | undefined;
    const height = id ? subtreeHeight(this.rows(), id) : 1;
    if (depthOf(this.rows(), parentId) + 1 + height > ORG_MAX_DEPTH) return { field: 'parentId', message: this.org().tooDeep };
    return null;
  };

  constructor() {
    this.load();
  }

  load(): void {
    forkJoin({
      positions: this.api.list<PagedResult<AdminOrgPosition>>('org-positions', { limit: 100 }),
      members: this.api.list<PagedResult<AdminBodyMember>>('members', { limit: 200 }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ positions, members }) => {
          this.loadError.set(false);
          this.rows.set(positions.data.map((r) => ({ ...r, id: String(r.id), parentId: r.parentId === null ? null : String(r.parentId) })));
          this.members.set(members.data);
        },
        error: () => this.loadError.set(true),
      });
  }

  holderCount(id: string): number {
    return this.members().filter((m) => String(m.orgPositionId ?? '') === id).length;
  }

  add(parent: AdminOrgPosition | null): void {
    this.usages.set(null);
    this.isNew.set(true);
    this.draft.set(null);
    this.editing.set({ nameAr: '', nameEn: '', parentId: parent ? parent.id : '', tone: 'auto', showHolders: true, isPublished: true });
  }

  edit(row: AdminOrgPosition): void {
    this.usages.set(null);
    this.isNew.set(false);
    this.draft.set(null);
    this.editing.set({ ...row, parentId: row.parentId ?? '', nameEn: row.nameEn ?? '' });
  }

  closeEditor(): void {
    this.editing.set(null);
    this.draft.set(null);
  }

  onSaved(): void {
    this.closeEditor();
    this.load();
  }

  private siblings(row: AdminOrgPosition): AdminOrgPosition[] {
    return this.tree()
      .map((i) => i.row)
      .filter((r) => r.parentId === row.parentId);
  }

  canMove(row: AdminOrgPosition, step: -1 | 1): boolean {
    const list = this.siblings(row);
    const at = list.findIndex((r) => r.id === row.id);
    return at + step >= 0 && at + step < list.length;
  }

  /** Swaps a position with its neighbour among its siblings; the whole sibling row is renumbered. */
  move(row: AdminOrgPosition, step: -1 | 1): void {
    const list = this.siblings(row);
    const from = list.findIndex((r) => r.id === row.id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= list.length) return;
    const next = [...list];
    [next[from], next[to]] = [next[to], next[from]];
    const body = next.map((r, i) => ({ id: r.id, sortOrder: i + 1 }));
    const before = this.rows();
    const order = new Map(body.map((b) => [b.id, b.sortOrder]));
    this.rows.set(before.map((r) => (order.has(r.id) ? { ...r, sortOrder: order.get(r.id)! } : r)));
    this.busy.set(true);
    this.api
      .reorder('org-positions', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.announce.set(`${row.nameAr}: ${to + 1} / ${list.length}`);
        },
        error: (err: ApiError) => {
          this.busy.set(false);
          this.rows.set(before);
          this.fail(err);
        },
      });
  }

  confirmDelete(): void {
    const row = this.deleteTarget();
    if (!row) return;
    this.deleteTarget.set(null);
    this.usages.set(null);
    this.busy.set(true);
    this.api
      .remove('org-positions', row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.rows.update((list) => list.filter((r) => r.id !== row.id));
          this.toast.show(this.dict().admin.deleted);
        },
        error: (err: ApiError) => {
          this.busy.set(false);
          const body = err.error as { code?: string; usages?: Usage[] } | null;
          if (err.status === 409 && Array.isArray(body?.usages)) {
            this.usageTitle.set(pickName(row, 'ar'));
            this.usages.set(body.usages);
          } else {
            this.fail(err);
          }
        },
      });
  }

  private fail(err: ApiError): void {
    this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
  }
}
