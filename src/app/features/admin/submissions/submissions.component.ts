import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminSubmission, PagedResult } from '../../../core/api-types.admin';
import type { ContactMessageType } from '../../../core/api-types.public';

const MESSAGE_TYPES: readonly ContactMessageType[] = ['enquiry', 'complaint', 'suggestion'];
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';

/** `admin/submissions` — a merged inbox for contact messages and
 * donations (plan B7). No single-item GET exists (list/handle/remove
 * only, confirmed against openapi.json), and the list response is a
 * redacted summary (no message body text, no donation provider detail)
 * — `AdminSubmission`'s shape was corrected against a real response at
 * B7 kickoff, same discipline as B6's `AdminOverview` fix. */
@Component({
  selector: 'app-admin-submissions',
  imports: [DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .sub-filter {
      max-width: 260px;
      margin-bottom: 14px;
    }
    /* A complaint stands out in the list (doc 46 F4). */
    .sub-type.is-complaint {
      display: inline-block;
      padding: 1px 9px;
      border-radius: 999px;
      background: var(--danger);
      color: #fff;
      font-size: 0.8rem;
      font-weight: 700;
    }
  `,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.submissions }}</h1>
        <p>#contact · {{ dict().donate }}</p>
      </div>
    </div>
    <div class="panel">
      <!-- Doc 46 F4: filter by message type (?type=); donations have none. -->
      <div class="field sub-filter">
        <label for="sub-type">{{ dict().admin.f46.type }}</label>
        <select id="sub-type" (change)="setType($any($event.target).value)">
          <option value="" [selected]="!type()">{{ dict().admin.f46.allTypes }}</option>
          @for (t of messageTypes; track t) {
            <option [value]="t" [selected]="type() === t">{{ dict().contactPage.types[t] }}</option>
          }
        </select>
      </div>
      <div class="tblw">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ dict().admin.fKind }}</th>
              <th>{{ dict().admin.f46.type }}</th>
              <th>{{ dict().admin.fName }}</th>
              <th>{{ dict().admin.fValue }}</th>
              <th>{{ dict().admin.fDate }}</th>
              <th>{{ dict().admin.handledFilter }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.id) {
              <tr>
                <td><span class="tagx">{{ row.kind === 'donation' ? dict().admin.donation : dict().admin.message }}</span></td>
                <td>
                  @if (row.messageType; as t) {
                    <span class="sub-type" [class.is-complaint]="t === 'complaint'">{{ dict().contactPage.types[t] }}</span>
                  } @else {
                    —
                  }
                </td>
                <td>{{ row.name ?? '—' }}<br /><span class="mono fs-80 muted">{{ row.email ?? '—' }}</span></td>
                <td class="mono">{{ row.amountSar ?? '—' }}</td>
                <td class="mono fs-84">{{ dateOnly(row.createdAt) }}</td>
                <td><span class="pill" [class.ok]="row.status === 'handled' || row.status === 'paid'" [class.draft]="row.status === 'new' || row.status === 'pending'">{{ row.status }}</span></td>
                <td>
                  <div class="acts">
                    @if (row.kind === 'message' && row.status === 'new') {
                      <button type="button" class="btn btn-quiet xs" (click)="markHandled(row)">{{ dict().admin.markHandled }}</button>
                    }
                    <button type="button" class="btn btn-danger xs" (click)="askDelete(row)">{{ dict().admin.del }}</button>
                  </div>
                </td>
              </tr>
            }
            @if (!rows().length) {
              <tr>
                <td colspan="7" class="td-empty">{{ dict().admin.nothing }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- <760px fallback (plan P8) — same gap as users.component.ts. -->
      <div class="rows">
        @for (row of rows(); track row.id) {
          <div class="row-card">
            <div class="rc-head">
              <span class="rc-title">{{ row.name ?? '—' }}</span>
              <span class="pill" [class.ok]="row.status === 'handled' || row.status === 'paid'" [class.draft]="row.status === 'new' || row.status === 'pending'">{{ row.status }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fKind }}:</span>
              <span class="rc-value"><span class="tagx">{{ row.kind === 'donation' ? dict().admin.donation : dict().admin.message }}</span></span>
            </div>
            @if (row.messageType; as t) {
              <div class="rc-field">
                <span class="rc-label">{{ dict().admin.f46.type }}:</span>
                <span class="rc-value"><span class="sub-type" [class.is-complaint]="t === 'complaint'">{{ dict().contactPage.types[t] }}</span></span>
              </div>
            }
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fValue }}:</span>
              <span class="rc-value mono">{{ row.amountSar ?? '—' }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fDate }}:</span>
              <span class="rc-value mono">{{ dateOnly(row.createdAt) }}</span>
            </div>
            <div class="rc-foot">
              <div class="acts">
                @if (row.kind === 'message' && row.status === 'new') {
                  <button type="button" class="btn btn-quiet xs" (click)="markHandled(row)">{{ dict().admin.markHandled }}</button>
                }
                <button type="button" class="btn btn-danger xs" (click)="askDelete(row)">{{ dict().admin.del }}</button>
              </div>
            </div>
          </div>
        }
        @if (!rows().length) {
          <p class="muted">{{ dict().admin.nothing }}</p>
        }
      </div>
    </div>

    <app-dialog [open]="deleteTarget() !== null" [heading]="dict().admin.confirmEraseT" (close)="deleteTarget.set(null)">
      <p>{{ dict().admin.confirmEraseP }}</p>
      <div class="row mt-18">
        <button type="button" class="btn btn-danger sm" (click)="confirmDelete()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="deleteTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminSubmissionsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly rows = signal<AdminSubmission[]>([]);
  readonly deleteTarget = signal<AdminSubmission | null>(null);
  readonly messageTypes = MESSAGE_TYPES;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** `?type=` — an unknown value is ignored rather than sent (the API 400s on it). */
  readonly type = toSignal(
    this.route.queryParamMap.pipe(map((q) => (MESSAGE_TYPES as readonly string[]).includes(q.get('type') ?? '') ? (q.get('type') as ContactMessageType) : null)),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      this.type();
      untracked(() => this.load());
    });
  }

  setType(value: string): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { type: value || null }, queryParamsHandling: 'merge' });
  }

  dateOnly(iso: string): string {
    return iso.slice(0, 10);
  }

  load(): void {
    this.api
      .raw<PagedResult<AdminSubmission>>('get', '/submissions', undefined, { limit: 200, type: this.type() ?? undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.rows.set(res.data));
  }

  markHandled(row: AdminSubmission): void {
    this.api
      .raw<AdminSubmission>('patch', `/submissions/${row.id}/handle`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(this.dict().admin.handled);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  askDelete(row: AdminSubmission): void {
    this.deleteTarget.set(row);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.api
      .raw<void>('delete', `/submissions/${target.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.toast.show(this.dict().admin.deleted);
          this.load();
        },
        error: (err: ApiError) => {
          this.deleteTarget.set(null);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
