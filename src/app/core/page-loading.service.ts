import { Injectable, signal } from '@angular/core';

/**
 * A page that fetches its data after the router has already finished (the
 * governance rail reuses one component across sub-pages, so no resolver
 * holds the navigation open) sets this while it waits, so the shell's
 * route bar shows for that wait too.
 */
@Injectable({ providedIn: 'root' })
export class PageLoadingService {
  readonly busy = signal(false);
}
