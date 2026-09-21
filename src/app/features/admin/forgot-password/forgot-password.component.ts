import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { messageFor } from '../../../core/error-messages';
import { LogoComponent } from '../../../shared/ui/logo/logo.component';
import { AdminGuestShellComponent } from '../../../layout/admin-guest-shell/admin-guest-shell.component';

/**
 * Plan B1 / FR-A-10: the backend returns an identical 2xx response whether
 * or not the email exists — there is no "not found" case for this form to
 * accidentally leak, because the backend never produces one. A genuine
 * 429 (3/hour/IP throttle) or network failure is a different kind of
 * information than "does this email exist," and masking those as success
 * would just be misleading UX, not privacy — so only the real success
 * path shows the sent message; a real error shows a real error.
 */
@Component({
  selector: 'app-admin-forgot-password',
  imports: [FormsModule, RouterLink, LogoComponent, AdminGuestShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-admin-guest-shell>
      <div class="box">
        <div class="lg"><app-logo /></div>
        <h1>{{ dict().admin.forgotT }}</h1>
        @if (sent()) {
          <p>{{ dict().admin.forgotSent }}</p>
        } @else {
          <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
            <div class="field">
              <label for="fe">{{ dict().admin.email }}</label>
              <input id="fe" name="email" type="email" email dir="ltr" [(ngModel)]="email" required />
            </div>
            @if (errorMessage(); as msg) {
              <p class="field-error">{{ msg }}</p>
            }
            <button class="btn btn-primary block" type="submit" [disabled]="submitting() || f.invalid">{{ dict().send }}</button>
          </form>
        }
        <p class="text-muted-sm mt-16">
          <a routerLink="/admin/login">{{ dict().back }}</a>
        </p>
      </div>
    </app-admin-guest-shell>
  `,
})
export class ForgotPasswordComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  email = '';
  readonly submitting = signal(false);
  readonly sent = signal(false);
  readonly errorMessage = signal<string | null>(null);

  submit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.api
      .raw<void>('post', '/auth/forgot', { email: this.email })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.sent.set(true),
        error: (err: ApiError) => {
          this.submitting.set(false);
          const locale = this.localeSvc.locale();
          this.errorMessage.set(err.status === 429 ? this.dict().admin.loginRateLimited : (err.uiMessage ?? messageFor(err.code, locale)));
        },
      });
  }
}
