import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { formatDate as formatDateFor } from '../../../core/format';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { SessionSummary } from '../../../core/api-types.admin';

/**
 * Plan B1 / FR-A-08. Also what the `ops` nav group's "sessions" entry
 * points at (plan Decision 3) — `GET admin/auth/sessions` is self-scoped
 * to the caller (confirmed at `auth.controller.ts:64-66`,
 * `listSessions(req.user!.id, ...)`), so there is no separate admin-wide
 * sessions view to build; this is the whole screen, under two routes.
 */
@Component({
  selector: 'app-admin-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap wrap-pad">
      <h1 class="h2">{{ dict().admin.sessionsT }}</h1>
      @if (errorMessage(); as msg) {
        <p class="field-error">{{ msg }}</p>
      }
      <div class="session-list">
        @for (s of sessions(); track s.id) {
          <div class="session-row">
            <span class="session-info">
              <b>{{ s.userAgent ?? '—' }}</b>
              @if (s.isCurrent) {
                <span class="tagx teal">{{ dict().admin.current }}</span>
              }
              <span class="text-muted-sm">{{ dict().admin.lastSeen }}: {{ formatDate(s.lastSeenAt) }}</span>
            </span>
            @if (!s.isCurrent) {
              <button type="button" class="btn btn-danger xs" (click)="endOne(s.id)">{{ dict().admin.endSession }}</button>
            }
          </div>
        }
      </div>
      @if (sessions().length > 1) {
        <button type="button" class="btn btn-ghost sm mt-16" (click)="endAllOther()">{{ dict().admin.endAllOther }}</button>
      }
    </div>
  `,
  // Scoped, not inline — same CSP reasoning as the login screens. Row
  // wraps to a stacked layout on narrow widths rather than a horizontal
  // grid — this screen has only 1-3 rows typically, so the full B3
  // responsive-table decision doesn't apply here, but the underlying
  // reason (long user-agent strings, overflow-wrap) still does.
  styles: `
    .session-list { border-top: 1px solid var(--line); }
    .session-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 4px; border-bottom: 1px solid var(--line); }
    .session-info { display: flex; flex-direction: column; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
  `,
})
export class SessionsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  // A1: locale-bound so Arabic sessions read Arabic month names.
  readonly formatDate = (iso: string | null | undefined) => formatDateFor(iso, this.localeSvc.locale());
  readonly sessions = signal<SessionSummary[]>([]);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.load();
  }

  private load(): void {
    this.api
      .raw<SessionSummary[]>('get', '/auth/sessions')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.sessions.set(rows),
        error: (err: ApiError) => this.errorMessage.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale())),
      });
  }

  endOne(id: string): void {
    this.api
      .raw<void>('delete', `/auth/sessions/${id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.sessions.update((rows) => rows.filter((s) => s.id !== id)),
        error: (err: ApiError) => this.errorMessage.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale())),
      });
  }

  endAllOther(): void {
    this.api
      .raw<void>('delete', '/auth/sessions')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.sessions.update((rows) => rows.filter((s) => s.isCurrent)),
        error: (err: ApiError) => this.errorMessage.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale())),
      });
  }
}
