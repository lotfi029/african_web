import { Injectable, signal } from '@angular/core';

export interface ToastAction {
  label: string;
  run: () => void;
}

/**
 * Single-slot toast, matching the prototype's #toast singleton
 * (07-admin.js's `window.toast(msg, bad)`) — one message at a time, a new
 * call restarts the dismiss timer rather than queuing.
 *
 * B2 (docs/39 P1 item 6) added the optional `action`: the publish toggle's
 * undo needs a clickable "تراجع" inside a toast whose container is
 * `pointer-events:none` (components.css's `.toast` — deliberately, so the
 * pill never blocks a click on whatever's behind it). `ToastComponent`
 * makes only its own action button `pointer-events:auto`. Every existing
 * caller passes no third argument, so `show()`'s behaviour for them is
 * unchanged — duration stays 2600/4000ms; only a toast with an action
 * gets the longer 5s window `action.run` needs to be worth clicking.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _message = signal('');
  private readonly _bad = signal(false);
  private readonly _visible = signal(false);
  private readonly _action = signal<ToastAction | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly message = this._message.asReadonly();
  readonly bad = this._bad.asReadonly();
  readonly visible = this._visible.asReadonly();
  readonly action = this._action.asReadonly();

  show(message: string, bad = false, action?: ToastAction): void {
    clearTimeout(this.timer);
    this._message.set(message);
    this._bad.set(bad);
    this._action.set(action ?? null);
    this._visible.set(true);
    const duration = action ? 5000 : bad ? 4000 : 2600;
    this.timer = setTimeout(() => this._visible.set(false), duration);
  }

  /** Called by `ToastComponent`'s own action button — runs it, then hides the toast immediately (no reason to wait out the rest of the timer). */
  runAction(): void {
    const action = this._action();
    if (!action) return;
    clearTimeout(this.timer);
    this._visible.set(false);
    this._action.set(null);
    action.run();
  }

  /**
   * Clears a pending action without hiding the toast's message (which
   * keeps fading out on its own timer). For a component whose action
   * closes over itself (B2's undo calls back into the table that showed
   * it) to call from its own `DestroyRef.onDestroy`: the action becomes
   * unreachable the moment its component is gone, and leaving a dead
   * "تراجع" button clickable would be confusing, not merely stale.
   */
  clearAction(): void {
    this._action.set(null);
  }
}
