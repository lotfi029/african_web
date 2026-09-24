import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

/**
 * Ports 01-head.html's `#toast` skeleton — mounted once at the app root.
 *
 * `role="status"`/`aria-live="polite"`/`aria-atomic="true"` (plan M8): the
 * container itself is permanent so assistive tech has a stable live
 * region to watch, but the text inside only exists while `visible()` is
 * true — CSS previously hid the dismissed toast with `opacity` alone
 * (components.css's `.toast`/`.toast.show`), which keeps the last message
 * in the accessibility tree indefinitely after it fades out. An `@if`
 * here, not `[hidden]` there, is what actually removes it.
 *
 * B2: an optional action button (`toast.action()`) — `.toast` itself
 * stays `pointer-events:none` (components.css's own comment on why), so
 * only `.toast-act` opts back in; the rest of the pill still never blocks
 * a click on whatever's behind it.
 */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast" [class.show]="toast.visible()" [class.bad]="toast.bad()" role="status" aria-live="polite" aria-atomic="true">
      @if (toast.visible()) {
        {{ toast.message() }}
        @if (toast.action(); as action) {
          <button type="button" class="toast-act" (click)="toast.runAction()">{{ action.label }}</button>
        }
      }
    </div>
  `,
})
export class ToastComponent {
  protected readonly toast = inject(ToastService);
}
