import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminBodyMember, AdminGovernanceBody, AdminOrgPosition, PagedResult } from '../../../core/api-types.admin';
import { parentOptions } from '../org-chart/org-tree';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef, RowActionDef, ThumbnailDef, ValidationResult } from '../kernel/collection-config';
import { mintPreviewToken, memberPreviewHref } from '../kernel/preview-link';
import { publicPageHref } from '../kernel/public-page-link';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { AssetLookupService } from '../kernel/asset-lookup.service';

/** Doc 49 §3.2: the API's limits and formats, checked before saving. */
export const BRIEF_MAX = 600;
export const MEMBER_PHONE_RE = /^\+?[0-9 ()\-]{6,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateMember(d: Record<string, unknown>, a: { fBody: string; req: string; badPhone: string; badEmail: string }): ValidationResult {
  if (!d['bodyId']) return { field: 'bodyId', message: `${a.fBody} — ${a.req}` };
  const phone = String(d['phone'] ?? '').trim();
  if (phone && !MEMBER_PHONE_RE.test(phone)) return { field: 'phone', message: a.badPhone };
  const email = String(d['email'] ?? '').trim();
  if (email && !EMAIL_RE.test(email)) return { field: 'email', message: a.badEmail };
  return null;
}

/** `admin/members?bodyId=` — one panel per governance body (assembly,
 * board), each fetched with a real `?bodyId=` filter (never a
 * client-side slice of one unfiltered list) and reorder scoped to that
 * body's own members only. Bodies themselves aren't a menu screen (no
 * `admin/bodies` CRUD entry in the page map) — just read here to build
 * the panels and the editor's `bodyId` select. */
@Component({
  selector: 'app-admin-members',
  imports: [RouterLink, CollectionTableComponent, InlineEditorComponent],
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
    <app-inline-editor
      collection="members"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [previewLabel]="!isNew() ? dict().admin.mPreviewProfile : null"
      (previewClick)="preview(editing() ?? {})"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    />
    @if (bodyFilter()) {
      <!-- Doc 52 §1.6: opened from the assembly screen with ?bodyId=. -->
      <p class="adm-note"><a [routerLink]="[]" [queryParams]="{ bodyId: null }" queryParamsHandling="merge">{{ dict().admin.d52.showAllBodies }}</a></p>
    }
    @for (body of shownBodies(); track body.id) {
      <div class="panel">
        <h3>{{ body.nameAr }} <span class="pill ok">{{ rows()[body.id]?.length ?? 0 }}</span></h3>
        <app-collection-table collection="members" [rows]="rows()[body.id] ?? []" [total]="totals()[body.id]" [columns]="columns()" [thumbnail]="thumbnail" [rowActions]="rowActions()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load(body.id)" />
      </div>
    }
  `,
})
export class AdminMembersComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly dict = this.localeSvc.dict;
  readonly bodies = signal<AdminGovernanceBody[]>([]);
  /** 018: the org-chart positions, for «المنصب في الهيكل التنظيمي». */
  readonly positions = signal<AdminOrgPosition[]>([]);
  private readonly route = inject(ActivatedRoute);
  /** Doc 52 §1.6: `?bodyId=` shows that body's panel only (the editor still offers every body). */
  readonly bodyFilter = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('bodyId'))), { initialValue: null });
  readonly shownBodies = computed(() => {
    const id = this.bodyFilter();
    const all = this.bodies();
    return id && all.some((b) => b.id === id) ? all.filter((b) => b.id === id) : all;
  });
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
      // Doc 52 §2: every member has a public profile now — flag the thin
      // ones. On a non-primary column, so the phone row-cards show it too.
      { label: a.fJob, value: (r) => r.roleAr, badge: (r) => this.profileGaps(r) },
      { label: a.fBody, value: (r) => this.bodies().find((b) => b.id === r.bodyId)?.nameAr ?? '—' },
    ];
  });

  /** Doc 50 §3.4: "View page" opens the public profile (published members only). */
  readonly rowActions = computed<RowActionDef<AdminBodyMember>[]>(() => [
    {
      label: this.dict().admin.viewPage,
      hidden: (r) => !r.isPublished,
      run: (r) => window.open(publicPageHref(this.localeSvc.locale(), `governance/${this.subOf(r.bodyId)}/${r.id}`), '_blank', 'noopener'),
    },
  ]);

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const basic = a.mGrpBasic;
    return [
      { group: basic, name: 'bodyId', label: a.fBody, kind: 'select', required: true, options: this.bodies().map((b) => ({ value: b.id, label: b.nameAr })) },
      { group: basic, name: 'nameAr', label: a.fNameAr, kind: 'text', required: true, maxLength: 191 },
      { group: basic, name: 'nameEn', label: a.fNameEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { group: basic, name: 'roleAr', label: a.fJobAr, kind: 'text', required: true, maxLength: 120 },
      { group: basic, name: 'roleEn', label: a.fJobEn, kind: 'text', dir: 'ltr', maxLength: 120 },
      { group: basic, name: 'termFromYear', label: a.fTerm, kind: 'text', dir: 'ltr' },
      { group: basic, name: 'photoAssetId', label: a.fPhoto, kind: 'asset', assetKind: 'image' },
      { group: basic, name: 'orgPositionId', label: a.org.fPosition, kind: 'select', hint: a.org.positionHint, options: [{ value: '', label: a.org.none }, ...parentOptions(this.positions(), null, 'ar')] },
      { group: basic, name: 'isPublished', label: a.pub, kind: 'checkbox' },
      { group: a.mGrpBrief, name: 'briefAr', label: a.fBriefAr, kind: 'textarea', maxLength: BRIEF_MAX, enforceMax: true, hint: a.briefHint },
      { group: a.mGrpBrief, name: 'briefEn', label: a.fBriefEn, kind: 'textarea', dir: 'ltr', maxLength: BRIEF_MAX, enforceMax: true, hint: a.briefHint },
      { group: a.mGrpProfile, name: 'bodyAr', label: a.fProfileAr, kind: 'markdown', full: true, maxLength: 20000 },
      { group: a.mGrpProfile, name: 'bodyEn', label: a.fProfileEn, kind: 'markdown', dir: 'ltr', full: true, maxLength: 20000 },
      { group: a.mGrpContact, name: 'phone', label: a.fPhone, kind: 'text', dir: 'ltr', placeholder: '+966 5X XXX XXXX', hint: a.contactWarn },
      { group: a.mGrpContact, name: 'email', label: a.fEmail, kind: 'text', dir: 'ltr', placeholder: 'name@example.org', hint: a.contactWarn, maxLength: 190 },
    ];
  });

  readonly validate = (d: Record<string, unknown>): ValidationResult => validateMember(d, this.dict().admin);

  /** "No photo · No bio" for a member whose profile page would look empty, else null. */
  profileGaps(r: AdminBodyMember): string | null {
    const a = this.dict().admin;
    const noText = ![r.briefAr, r.briefEn, r.bodyAr, r.bodyEn].some((v) => v?.trim());
    const gaps = [!r.photoAssetId ? a.mNoPhoto : null, noText ? a.mNoBio : null].filter(Boolean);
    return gaps.length ? gaps.join(' · ') : null;
  }

  private subOf(bodyId: string): string {
    return this.bodies().find((b) => b.id === bodyId)?.slug === 'assembly' ? 'assembly-members' : 'board-members';
  }

  /** Doc 50 §3.3: mints a preview token and opens the member's profile with it (noindex there). */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    if (!id) return;
    const sub = this.subOf(String(draft['bodyId'] ?? ''));
    const tab = window.open('', '_blank');
    mintPreviewToken(this.api, 'body_members', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = memberPreviewHref(this.localeSvc.locale(), sub, id, res.token);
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

  constructor() {
    this.api
      .list<PagedResult<AdminGovernanceBody>>('bodies', { limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.bodies.set(res.data);
        for (const body of res.data) this.load(body.id);
      });
    // 018: an older API has no org-positions route — the select then offers «بلا منصب» only.
    this.api
      .list<PagedResult<AdminOrgPosition>>('org-positions', { limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.positions.set(res.data.map((p) => ({ ...p, id: String(p.id), parentId: p.parentId === null ? null : String(p.parentId) }))), error: () => this.positions.set([]) });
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
    this.editing.set({ bodyId: this.shownBodies()[0]?.id ?? '', nameAr: '', nameEn: '', roleAr: '', roleEn: '', termFromYear: '', photoAssetId: null, orgPositionId: '', isPublished: true, briefAr: '', briefEn: '', bodyAr: '', bodyEn: '', phone: '', email: '' });
  }

  onEdit(row: AdminBodyMember): void {
    this.isNew.set(false);
    // AFRICA-PERF-2.6: the list may leave out long text; edit the full row.
    // If that read fails the list row still opens: buildBody never sends a
    // field the draft lacks, so nothing is erased.
    this.api.get<AdminBodyMember>('members', row.id).subscribe({
      next: (full) => this.editing.set({ ...full, orgPositionId: full.orgPositionId ?? '' }),
      error: () => this.editing.set({ ...row, orgPositionId: row.orgPositionId ?? '' }),
    });
  }

  onSaved(): void {
    this.editing.set(null);
    for (const body of this.bodies()) this.load(body.id);
  }
}
