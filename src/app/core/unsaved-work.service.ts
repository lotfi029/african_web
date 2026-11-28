import { DestroyRef, Injectable, inject } from '@angular/core';

/**
 * Review W2: which admin screens hold an unsaved draft right now.
 *
 * A form registers a check for as long as it is mounted
 * (`registerUnsavedWork`); `admin-session-expired.interceptor.ts` asks
 * `any()` before it navigates away on a 401 or a 403
 * PASSWORD_CHANGE_REQUIRED — navigating would destroy the form, and the
 * draft with it. With a draft open it shows the re-sign-in dialog in place
 * instead (`AdminReauthService`).
 */
@Injectable({ providedIn: 'root' })
export class UnsavedWorkService {
  private readonly checks = new Set<() => boolean>();

  register(check: () => boolean): () => void {
    this.checks.add(check);
    return () => this.checks.delete(check);
  }

  any(): boolean {
    for (const check of this.checks) if (check()) return true;
    return false;
  }
}

/** Call from a component's constructor or a field initializer: registered until it is destroyed. */
export function registerUnsavedWork(check: () => boolean): void {
  const unregister = inject(UnsavedWorkService).register(check);
  inject(DestroyRef).onDestroy(unregister);
}
