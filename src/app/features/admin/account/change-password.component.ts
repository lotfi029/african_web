import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';

/** Plan B1 / FR-A-08: a successful change revokes every session but the
 * current one — the backend does this, nothing for this form to trigger
 * separately. */
@Component({
  selector: 'app-admin-change-password',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap wrap-pad">
      <div class="login-card">
        <h1 class="h2">{{ dict().admin.changePassT }}</h1>
        @if (done()) {
          <p class="lede">{{ dict().admin.changePassDone }}</p>
        } @else {
          <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
            <div class="field">
              <label for="cp">{{ dict().admin.currentPass }}</label>
              <input id="cp" name="currentPassword" type="password" autocomplete="current-password" [(ngModel)]="currentPassword" required />
            </div>
            <div class="field">
              <label for="np">{{ dict().admin.newPass }}</label>
              <input id="np" name="newPassword" type="password" autocomplete="new-password" minlength="8" [(ngModel)]="newPassword" required />
            </div>
            @if (errorMessage(); as msg) {
              <p class="field-error">{{ msg }}</p>
            }
            <button class="btn btn-primary block" type="submit" [disabled]="submitting() || f.invalid">{{ dict().admin.save }}</button>
          </form>
        }
      </div>
    </div>
  `,
  styles: `.login-card { max-width: 420px; }`,
})
export class ChangePasswordComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  currentPassword = '';
  newPassword = '';
  readonly submitting = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);

  submit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.api
      .raw<void>('patch', '/auth/password', { currentPassword: this.currentPassword, newPassword: this.newPassword })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.done.set(true);
          this.currentPassword = '';
          this.newPassword = '';
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          this.errorMessage.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()));
        },
      });
  }
}
