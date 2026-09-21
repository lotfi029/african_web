import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { LogoComponent } from '../../../shared/ui/logo/logo.component';
import { AdminGuestShellComponent } from '../../../layout/admin-guest-shell/admin-guest-shell.component';

/**
 * Plan B1. The backend returns one generic 401 (UNAUTHENTICATED) for
 * locked/unknown/wrong-password alike — it cannot be distinguished
 * client-side, and this form must not try to. A 429 (RATE_LIMITED) is the
 * one other case worth a distinct message, since "too many attempts"
 * really is different advice from "check your password".
 *
 * No auto-retry on failure anywhere in this component: login is throttled
 * both 5/min/IP and 5/min/email (plan ground truth) — an automatic retry
 * loop would be the thing that trips the limit, not a user mashing the
 * button.
 */
@Component({
  selector: 'app-admin-login',
  imports: [FormsModule, RouterLink, LogoComponent, AdminGuestShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-admin-guest-shell>
      <div class="box">
        <div class="lg"><app-logo /></div>
        <h1>{{ dict().admin.loginT }}</h1>
        <p>{{ dict().admin.loginP }}</p>
        <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
          <div class="field">
            <label for="le">{{ dict().admin.email }}</label>
            <input id="le" name="email" type="email" email dir="ltr" autocomplete="username" [(ngModel)]="email" required />
          </div>
          <div class="field">
            <label for="lp">{{ dict().admin.pass }}</label>
            <input id="lp" name="password" type="password" autocomplete="current-password" [(ngModel)]="password" required />
          </div>
          @if (errorMessage(); as msg) {
            <p class="field-error">{{ msg }}</p>
          }
          <button class="btn btn-primary block" type="submit" [disabled]="submitting() || f.invalid">{{ dict().admin.login }}</button>
        </form>
        <p class="text-muted-sm mt-16">
          <a routerLink="/admin/forgot">{{ dict().admin.forgotT }}</a>
        </p>
      </div>
    </app-admin-guest-shell>
  `,
})
export class LoginComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  email = '';
  password = '';
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  submit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.auth
      .login(this.email, this.password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const redirect = this.route.snapshot.queryParamMap.get('redirect');
          void this.router.navigateByUrl(redirect && redirect.startsWith('/admin') ? redirect : '/admin');
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          const dict = this.dict();
          this.errorMessage.set(err.status === 429 ? dict.admin.loginRateLimited : dict.admin.loginError);
        },
      });
  }
}
