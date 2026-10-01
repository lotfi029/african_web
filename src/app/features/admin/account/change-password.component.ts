import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { passwordChecks, type PasswordRule } from '../../../core/password-policy';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';

/** Only a path inside the admin — never an outside URL from the query string. */
export function safeAdminRedirect(raw: string | null): string | null {
  return raw && /^\/admin(\/|$|\?)/.test(raw) && !raw.startsWith('/admin/account/password') ? raw : null;
}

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
        @if (auth.mustChangePassword()) {
          <!-- Doc 50 §6.4: why every admin page led here. -->
          <p class="adm-note warn" role="alert">{{ dict().admin.u.mustChangeBanner }}</p>
        }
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
              <input id="np" name="newPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" [(ngModel)]="newPassword" required aria-describedby="np-rules" />
              <ul class="pw-rules" id="np-rules">
                @for (c of checks(); track c.rule) {
                  <li [class.ok]="c.ok"><span aria-hidden="true">{{ c.ok ? '✓' : '•' }}</span> {{ dict().admin.u.rules[c.rule] }}</li>
                }
              </ul>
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
  styles: `
    .login-card {
      max-width: 420px;
    }
    .pw-rules {
      list-style: none;
      margin: 6px 0 0;
      padding: 0;
      font-size: 0.84rem;
      color: var(--muted);
    }
    .pw-rules li.ok {
      color: var(--ok-fg, var(--accent));
    }
  `,
})
export class ChangePasswordComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  currentPassword = '';
  private readonly newPasswordValue = signal('');
  get newPassword(): string {
    return this.newPasswordValue();
  }
  set newPassword(v: string) {
    this.newPasswordValue.set(v);
  }
  readonly checks = computed(() => passwordChecks(this.newPasswordValue(), { name: this.auth.user()?.name, email: this.auth.user()?.email }));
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
          this.currentPassword = '';
          this.newPassword = '';
          // Doc 50 §6.4: refresh `me` (mustChangePassword is now false), then
          // carry on to the page that was asked for, if any.
          const redirect = safeAdminRedirect(this.route.snapshot.queryParamMap.get('redirect'));
          this.auth.refreshMe().subscribe({
            next: () => {
              if (redirect) void this.router.navigateByUrl(redirect);
              else this.done.set(true);
            },
            error: () => this.done.set(true),
          });
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          const rule = (err.error as { rule?: PasswordRule } | null)?.rule;
          this.errorMessage.set(err.code === 'WEAK_PASSWORD' && rule ? this.dict().admin.u.rules[rule] : (err.uiMessage ?? messageFor(err.code, this.localeSvc.locale())));
        },
      });
  }
}
