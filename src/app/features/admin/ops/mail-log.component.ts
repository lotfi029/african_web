import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMailLogEntry, PagedResult } from '../../../core/api-types.admin';

@Component({
  selector: 'app-admin-mail-log',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.mailLog }}</h1>
      </div>
    </div>
    <div class="panel">
      <div class="tblw">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ dict().admin.mailKey }}</th>
              <th>{{ dict().admin.mailLogTo }}</th>
              <th>{{ dict().admin.mailLogStatus }}</th>
              <th>{{ dict().admin.mailLogAttempts }}</th>
              <th>{{ dict().admin.fDate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.id) {
              <tr>
                <td class="mono fs-82">{{ row.templateKey }}</td>
                <td class="mono fs-82" dir="ltr">{{ row.toEmail }}</td>
                <td>
                  <span class="pill" [class.ok]="row.status === 'sent'" [class.warn]="row.status === 'failed'" [class.draft]="row.status === 'queued' || row.status === 'skipped'">{{ row.status }}</span>
                  @if (row.error) {
                    <div class="hint mt-4">{{ row.error }}</div>
                  }
                </td>
                <td class="mono">{{ row.attempts }}</td>
                <td class="mono fs-84">{{ row.createdAt.slice(0, 10) }}</td>
                <td>
                  @if (row.status === 'failed' && row.hasPayload) {
                    <button type="button" class="btn btn-quiet xs" (click)="retry(row)">{{ dict().admin.mailLogRetry }}</button>
                  }
                </td>
              </tr>
            }
            @if (!rows().length) {
              <tr>
                <td colspan="6" class="td-empty">{{ dict().admin.nothing }}</td>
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
              <span class="rc-title mono">{{ row.templateKey }}</span>
              <span class="pill" [class.ok]="row.status === 'sent'" [class.warn]="row.status === 'failed'" [class.draft]="row.status === 'queued' || row.status === 'skipped'">{{ row.status }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.mailLogTo }}:</span>
              <span class="rc-value mono" dir="ltr">{{ row.toEmail }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.mailLogAttempts }}:</span>
              <span class="rc-value mono">{{ row.attempts }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fDate }}:</span>
              <span class="rc-value mono">{{ row.createdAt.slice(0, 10) }}</span>
            </div>
            @if (row.error) {
              <div class="hint">{{ row.error }}</div>
            }
            @if (row.status === 'failed' && row.hasPayload) {
              <div class="rc-foot">
                <div class="acts">
                  <button type="button" class="btn btn-quiet xs" (click)="retry(row)">{{ dict().admin.mailLogRetry }}</button>
                </div>
              </div>
            }
          </div>
        }
        @if (!rows().length) {
          <p class="muted">{{ dict().admin.nothing }}</p>
        }
      </div>
    </div>
  `,
})
export class AdminMailLogComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly rows = signal<AdminMailLogEntry[]>([]);

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .raw<PagedResult<AdminMailLogEntry>>('get', '/mail/log', undefined, { limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.rows.set(res.data));
  }

  retry(row: AdminMailLogEntry): void {
    this.api
      .raw<void>('post', `/mail/log/${row.id}/retry`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
