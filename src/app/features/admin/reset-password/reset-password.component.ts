import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { LogoComponent } from '../../../shared/ui/logo/logo.component';
import { AdminGuestShellComponent } from '../../../layout/admin-guest-shell/admin-guest-shell.component';

/** Plan B1 / FR-A-10: the reset link is single-use and 60-minute-expiry —
 * both enforced server-side; this form just relays whatever the backend
 * says about the token (expired/already-used surfaces as a normal error,
 * not a special case). */
@Component({
  selector: 'app-admin-reset-password',
  imports: [FormsModule, RouterLink, LogoComponent, AdminGuestShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-admin-guest-shell>
      <div class="box">
        <div class="lg"><app-logo /></div>
        <h1>{{ dict().admin.resetT }}</h1>
        @if (done()) {
          <p>{{ dict().admin.resetDone }}</p>
          <p class="mt-16"><a class="btn btn-primary" routerLink="/admin/login">{{ dict().admin.login }}</a></p>
        } @else {
          <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
            <div class="field">
              <label for="rp">{{ dict().admin.newPass }}</label>
              <input id="rp" name="password" type="password" autocomplete="new-password" minlength="8" [(ngModel)]="password" required />
            </div>
            @if (errorMessage(); as msg) {
              <p class="field-error">{{ msg }}</p>
            }
            <button class="btn btn-primary block" type="submit" [disabled]="submitting() || f.invalid">{{ dict().admin.save }}</button>
          </form>
        }
      </div>
    </app-admin-guest-shell>
  `,
})
export class ResetPasswordComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly token = toSignal(this.route.paramMap.pipe(map((p) => p.get('token') ?? '')), { initialValue: '' });

  readonly dict = this.localeSvc.dict;
  password = '';
  readonly submitting = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);

  submit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.api
      .raw<void>('post', `/auth/reset/${this.token()}`, { password: this.password })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.done.set(true),
        error: (err: ApiError) => {
          this.submitting.set(false);
          this.errorMessage.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()));
        },
      });
  }
}
