import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminGovernanceBody, AdminMeeting, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { mintPreviewToken } from '../kernel/preview-link';

/** `admin/meetings?bodyId=` — publishable, NOT sortable (newest-first by
 * `heldOn`, no drag handle — ground truth, confirmed: no
 * admin_meetingsCreateDto/UpdateDto in the reorder-capable set). */
@Component({
  selector: 'app-admin-meetings',
  imports: [RouterLink, CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · {{ dict().gov['assembly-meetings'] }} / {{ dict().gov['board-meetings'] }}</span>
        <h1>{{ dict().admin.menu.meetings }}</h1>
      </div>
      <button type="button" class="btn btn-primary sm" [disabled]="!bodies().length" (click)="add()">+ {{ dict().admin.add }}</button>
    </div>
    <app-inline-editor
      collection="meetings"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [previewLabel]="!isNew() ? dict().admin.preview + ' (' + dict().admin.open + ')' : null"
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
        <app-collection-table collection="meetings" [rows]="rows()[body.id] ?? []" [total]="totals()[body.id]" [columns]="columns()" [publishable]="true" [sortable]="false" (edit)="onEdit($event)" (changed)="load(body.id)" />
      </div>
    }
  `,
})
export class AdminMeetingsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly dict = this.localeSvc.dict;
  readonly bodies = signal<AdminGovernanceBody[]>([]);
  private readonly route = inject(ActivatedRoute);
  /** Doc 52 §1.6: `?bodyId=` shows that body's panel only (the editor still offers every body). */
  readonly bodyFilter = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('bodyId'))), { initialValue: null });
  readonly shownBodies = computed(() => {
    const id = this.bodyFilter();
    const all = this.bodies();
    return id && all.some((b) => b.id === id) ? all.filter((b) => b.id === id) : all;
  });
  readonly rows = signal<Record<string, AdminMeeting[]>>({});
  readonly totals = signal<Record<string, number>>({});
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly columns = computed<ColumnDef<AdminMeeting>[]>(() => {
    const a = this.dict().admin;
    const g = this.dict().govPage;
    return [
      { label: a.fNo, value: (r) => String(r.meetingNo), mono: true },
      { label: a.fTitleAr, value: (r) => r.titleAr, isPrimary: true },
      { label: a.fDate, value: (r) => r.heldOn, mono: true },
      { label: g.attend, value: (r) => `${r.attendeesCount}/${r.totalMembers}`, mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'bodyId', label: a.fBody, kind: 'select', required: true, options: this.bodies().map((b) => ({ value: b.id, label: b.nameAr })) },
      { name: 'meetingNo', label: a.fNo, kind: 'number', required: true },
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'heldOn', label: a.fDate, kind: 'date', required: true },
      { name: 'venueAr', label: a.fPlaceAr, kind: 'text', maxLength: 191 },
      { name: 'venueEn', label: a.fPlaceEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'attendeesCount', label: a.fAttend, kind: 'number' },
      { name: 'totalMembers', label: a.fTotal, kind: 'number' },
      { name: 'summaryAr', label: a.fSumAr, kind: 'textarea' },
      { name: 'summaryEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr' },
      { name: 'resolutionsAr', label: a.fDecAr, kind: 'markdown', full: true },
      { name: 'resolutionsEn', label: a.fDecEn, kind: 'markdown', dir: 'ltr', full: true },
      { name: 'minutesAssetId', label: a.fMinutes, kind: 'asset', assetKind: 'pdf' },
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
      .list<PagedResult<AdminMeeting>>('meetings', { bodyId, limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.update((r) => ({ ...r, [bodyId]: res.data }));
        this.totals.update((t) => ({ ...t, [bodyId]: res.total }));
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({
      bodyId: this.shownBodies()[0]?.id ?? '',
      meetingNo: 1,
      titleAr: '',
      titleEn: '',
      heldOn: new Date().toISOString().slice(0, 10),
      venueAr: '',
      venueEn: '',
      attendeesCount: 0,
      totalMembers: 0,
      summaryAr: '',
      summaryEn: '',
      resolutionsAr: '',
      resolutionsEn: '',
      minutesAssetId: null,
      isPublished: false,
    });
  }

  onEdit(row: AdminMeeting): void {
    this.isNew.set(false);
    // AFRICA-PERF-2.6: the list may leave out long text; edit the full row.
    // If that read fails the list row still opens: buildBody never sends a
    // field the draft lacks, so nothing is erased.
    this.api.get<AdminMeeting>('meetings', row.id).subscribe({
      next: (full) => this.editing.set({ ...full }),
      error: () => this.editing.set({ ...row }),
    });
  }

  onSaved(): void {
    this.editing.set(null);
    for (const body of this.bodies()) this.load(body.id);
  }

  /** Mints a real preview token and opens the meeting's real public
   * route (plan B6) — `/governance/{bodySlug}-meetings/{id}?preview=`.
   * The public side doesn't read `?preview=` yet (see
   * kernel/preview-link.ts's doc comment — a separate, flagged gap), so
   * this currently opens the live page as-is; once that's wired up this
   * link starts working with no further admin-side change. */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    const bodyId = draft['bodyId'] as string | undefined;
    const body = this.bodies().find((b) => b.id === bodyId);
    if (!id || !body) return;
    mintPreviewToken(this.api, 'meetings', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const locale = this.localeSvc.locale();
          const url = `/${locale}/governance/${body.slug}-meetings/${id}?preview=${encodeURIComponent(res.token)}`;
          window.open(url, '_blank', 'noopener');
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
