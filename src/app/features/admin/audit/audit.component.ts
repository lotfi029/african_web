import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminAuditLogEntry, PagedResult } from '../../../core/api-types.admin';

/** `admin/audit` — the last N changes, `entity`/`actor` filters only
 * (ground truth, confirmed against `AuditController.list`'s query
 * params — no date-range or action filter exists server-side). */
@Component({
  selector: 'app-admin-audit',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.audit }}</h1>
      </div>
    </div>
    <div class="panel">
      <div class="edgrid">
        <div class="field">
          <label for="fEntity">{{ dict().admin.entityFilter }}</label>
          <input id="fEntity" [(ngModel)]="entityFilter" (ngModelChange)="load()" dir="ltr" placeholder="partners, posts, …" />
        </div>
        <div class="field">
          <label for="fActor">{{ dict().admin.actorFilter }}</label>
          <input id="fActor" [(ngModel)]="actorFilter" (ngModelChange)="load()" dir="ltr" />
        </div>
      </div>
    </div>
    <div class="panel">
      @if (rows().length) {
        <div class="actlog">
          @for (entry of rows(); track entry.id) {
            <div>
              <span class="when">{{ formatTime(entry.createdAt) }}</span>
              <span>{{ entry.action }} · {{ entry.entityType }}{{ entry.entityLabel ? ' · ' + entry.entityLabel : '' }}</span>
            </div>
          }
        </div>
      } @else {
        <p class="hint">{{ dict().admin.noActivity }}</p>
      }
    </div>
  `,
})
export class AdminAuditComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly rows = signal<AdminAuditLogEntry[]>([]);
  entityFilter = '';
  actorFilter = '';

  constructor() {
    this.load();
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString(this.localeSvc.locale() === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  load(): void {
    this.api
      .raw<PagedResult<AdminAuditLogEntry>>('get', '/audit', undefined, { limit: 100, entity: this.entityFilter || undefined, actor: this.actorFilter || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.rows.set(res.data));
  }
}
