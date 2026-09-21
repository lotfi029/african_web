import { Injectable, signal } from '@angular/core';

/**
 * Single-slot toast, matching the prototype's #toast singleton
 * (07-admin.js's `window.toast(msg, bad)`) — one message at a time, a new
 * call restarts the dismiss timer rather than queuing.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _message = signal('');
  private readonly _bad = signal(false);
  private readonly _visible = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly message = this._message.asReadonly();
  readonly bad = this._bad.asReadonly();
  readonly visible = this._visible.asReadonly();

  show(message: string, bad = false): void {
    clearTimeout(this.timer);
    this._message.set(message);
    this._bad.set(bad);
    this._visible.set(true);
    this.timer = setTimeout(() => this._visible.set(false), bad ? 4000 : 2600);
  }
}
