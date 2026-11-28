import { Injectable, signal } from '@angular/core';

/**
 * Review W2: the in-place dialog `admin-session-expired.interceptor.ts`
 * opens instead of navigating, when an admin form holds an unsaved draft.
 * `login`: the session ended (401) — sign in again here, then retry the
 * save. `password`: the API wants a password change first (403
 * PASSWORD_CHANGE_REQUIRED) — change it in a new tab, then retry.
 * Rendered by `ReauthDialogComponent`, mounted once in the admin shell.
 */
export type ReauthReason = 'login' | 'password';

@Injectable({ providedIn: 'root' })
export class AdminReauthService {
  private readonly _reason = signal<ReauthReason | null>(null);
  readonly reason = this._reason.asReadonly();

  open(reason: ReauthReason): void {
    this._reason.set(reason);
  }

  close(): void {
    this._reason.set(null);
  }
}
