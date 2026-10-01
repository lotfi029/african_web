import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AdminApiService } from './admin-api.service';
import type { AdminUser, LoginResponse, MeResponse } from './api-types.admin';

/**
 * Session state for the admin dashboard (plan B0/B1).
 *
 * The CSRF token is an HMAC of the session hash, recomputed fresh by the
 * backend on every request that returns it (`POST admin/auth/login` and
 * `GET admin/me` both do) — it is **never** persisted to `localStorage`/
 * `sessionStorage`. That's not a missing feature: a page reload calls
 * `GET admin/me` once (see `refreshMe()`) and gets a fresh token back,
 * which is what lets "memory only" survive a reload without re-login.
 * Persisting it would add a needless divergence from the intended pattern
 * with no security benefit — it isn't a secret keyed to anything
 * persistent-storage-safe, just a value that happens to be cheap to
 * re-derive.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly api = inject(AdminApiService);

  private readonly _user = signal<AdminUser | null>(null);
  private readonly _csrfToken = signal<string | null>(null);
  /** null = not yet checked this session; false = checked, not logged in. */
  private readonly _checked = signal<boolean>(false);

  readonly user = this._user.asReadonly();
  readonly csrfToken = this._csrfToken.asReadonly();
  readonly checked = this._checked.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly isAdmin = computed(() => this._user()?.role === 'admin');
  /** Doc 50 §6.4: nothing but the change-password form until this is false. */
  readonly mustChangePassword = computed(() => !!this._user()?.mustChangePassword);

  login(email: string, password: string): Observable<LoginResponse> {
    return this.api.raw<LoginResponse>('post', '/auth/login', { email, password }).pipe(
      tap((res) => {
        this._user.set(res.user);
        this._csrfToken.set(res.csrfToken);
        this._checked.set(true);
      }),
    );
  }

  logout(): Observable<void> {
    // Tear down local state only after the request settles — a second tab
    // with a still-live cookie shouldn't race a local-only logout.
    return this.api.raw<void>('post', '/auth/logout').pipe(
      tap({
        next: () => this.clearLocal(),
        error: () => this.clearLocal(),
      }),
    );
  }

  /**
   * Re-fetches the session and a fresh CSRF token. Called once on app
   * init (via the auth guard) so a reload survives without re-login, and
   * again after any 401 to distinguish "truly logged out" from "the
   * in-memory state was never populated this tab".
   */
  refreshMe(): Observable<MeResponse> {
    return this.api.raw<MeResponse>('get', '/me').pipe(
      tap({
        next: (res) => {
          const { csrfToken, ...user } = res;
          this._user.set(user);
          this._csrfToken.set(csrfToken);
          this._checked.set(true);
        },
        error: () => {
          this.clearLocal();
          this._checked.set(true);
        },
      }),
    );
  }

  private clearLocal(): void {
    this._user.set(null);
    this._csrfToken.set(null);
  }

  /** Called by `admin-session-expired.interceptor.ts` when any admin API
   * call 401s — a session ended elsewhere (another tab's logout, an
   * admin revoking it, the 8h idle timeout) is only discoverable this
   * tab's own next request, and this is what lets that request's
   * response drive the same local-state teardown a normal logout does. */
  /** Doc 50 §6.4: the API answered 403 PASSWORD_CHANGE_REQUIRED — remember it so the guard sends every admin route to the change form. */
  markPasswordChangeRequired(): void {
    const user = this._user();
    if (user && !user.mustChangePassword) this._user.set({ ...user, mustChangePassword: true });
  }

  clearLocalOn401(): void {
    this.clearLocal();
  }
}
