import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { type PreloadingStrategy, type Route } from '@angular/router';
import { Observable, of, switchMap } from 'rxjs';

/** The subset of the Network Information API this reads (not in every browser). */
interface ConnectionHints {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * True unless the visitor asked to save data or is on a 2G-class link.
 * Unknown (no `navigator.connection`, e.g. Safari/Firefox) counts as fine.
 */
export function connectionAllowsPreload(connection: ConnectionHints | undefined): boolean {
  if (!connection) return true;
  if (connection.saveData) return false;
  return connection.effectiveType !== '2g' && connection.effectiveType !== 'slow-2g';
}

/** Emits once when the main thread is idle (or after a short fallback delay). */
export function whenIdle(timeoutMs = 4_000): Observable<void> {
  return new Observable<void>((subscriber) => {
    const done = () => {
      subscriber.next();
      subscriber.complete();
    };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(done, { timeout: timeoutMs });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(done, 1_500);
    return () => clearTimeout(id);
  });
}

/**
 * Perf pass 1.4: after the first page has loaded, fetch the code of the
 * few sections most visitors go to next, so those clicks don't wait on a
 * chunk download. Opt-in per route (`data: { preload: true }`) rather than
 * every lazy route — most visitors are on phones, where downloading the
 * whole app in the background costs real data — and skipped entirely on
 * Save-Data or a 2G connection. Admin is never marked. Browser only (the
 * server renders one route and exits).
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloadingStrategy implements PreloadingStrategy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (!this.isBrowser || route.data?.['preload'] !== true) return of(null);
    const connection = (navigator as Navigator & { connection?: ConnectionHints }).connection;
    if (!connectionAllowsPreload(connection)) return of(null);
    return whenIdle().pipe(switchMap(() => load()));
  }
}
