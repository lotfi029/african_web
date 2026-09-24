import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';

/**
 * C5 (docs/39 P2 item 13) — a sticky save bar for long, page-level forms
 * (settings-form/mail-settings), the same pattern admin.css's own
 * `.ed-foot` already uses for the editor dialog: sticky at the bottom,
 * negative margins cancelling `.panel`'s own padding so it reaches the
 * panel's edges. Shown by the caller only once its own form is dirty
 * (`@if (dirty()) { <app-admin-save-bar ... /> }`) — this component has no
 * opinion on what "dirty" means for a given form, only how to render the
 * bar once the caller decides it should show.
 *
 * The save button is `type="submit"`, not an output — placed inside the
 * caller's own `<form>`, a native submit click reaches that form's
 * `(ngSubmit)` the same way any other submit button would, so callers
 * don't need a second submit path just for this bar.
 */
@Component({
  selector: 'app-admin-save-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './save-bar.component.css',
  template: `
    <div class="adm-savebar">
      <button type="submit" class="btn btn-primary sm" [disabled]="submitting()">{{ dict().admin.save }}</button>
      <button type="button" class="btn btn-ghost sm" (click)="revert.emit()">{{ dict().admin.revert }}</button>
    </div>
  `,
})
export class SaveBarComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly dict = this.localeSvc.dict;

  readonly submitting = input(false);
  readonly revert = output<void>();
}
