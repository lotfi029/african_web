import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { AdminReauthService } from '../../../core/admin-reauth.service';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ToastService } from '../../../shared/ui/toast/toast.service';

/**
 * Review W2: signing in again (or getting past a required password change)
 * without leaving the screen, so the draft the editor has open survives.
 * Opened by `admin-session-expired.interceptor.ts` through
 * `AdminReauthService`; mounted once in the admin shell, above whatever
 * screen (and editor dialog) is open. The editor's own save already failed
 * and left the form as it was — after this, the user saves again.
 *
 * Same rules as the login page: one generic error for a 401, a distinct one
 * for 429, and never an automatic retry.
 */
@Component({
  selector: 'app-reauth-dialog',
  imports: [FormsModule, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [open]="reason() !== null" [heading]="reason() === 'password' ? dict().admin.reauthPassT : dict().admin.reauthT" (close)="reauth.close()">
      @if (reason() === 'password') {
        <p>{{ dict().admin.reauthPassP }}</p>
        <p class="mt-16"><a class="btn btn-ghost sm" href="/admin/account/password" target="_blank" rel="noopener">{{ dict().admin.reauthPassOpen }}</a></p>
        @if (errorMessage(); as msg) {
          <p class="field-error">{{ msg }}</p>
        }
        <p class="mt-16"><button class="btn btn-primary sm" type="button" [disabled]="submitting()" (click)="passwordChanged()">{{ dict().admin.reauthPassDone }}</button></p>
      } @else if (reason() === 'login') {
        <p>{{ dict().admin.reauthP }}</p>
        <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
          <div class="field">
            <label for="reauth-e">{{ dict().admin.email }}</label>
            <input id="reauth-e" name="email" type="email" email dir="ltr" autocomplete="username" [(ngModel)]="email" required />
          </div>
          <div class="field">
            <label for="reauth-p">{{ dict().admin.pass }}</label>
            <input id="reauth-p" name="password" type="password" autocomplete="current-password" [(ngModel)]="password" required />
          </div>
          @if (errorMessage(); as msg) {
            <p class="field-error">{{ msg }}</p>
          }
          <button class="btn btn-primary block" type="submit" [disabled]="submitting() || f.invalid">{{ dict().admin.login }}</button>
        </form>
      }
    </app-dialog>
  `,
})
export class ReauthDialogComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly reauth = inject(AdminReauthService);

  readonly dict = this.localeSvc.dict;
  readonly reason = this.reauth.reason;
  readonly open = computed(() => this.reason() !== null);
  email = '';
  password = '';
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    // Fresh state each time it opens; the email of the session that ended
    // is still known (the interceptor leaves local auth state alone here).
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.email = this.auth.user()?.email ?? this.email;
        this.password = '';
        this.submitting.set(false);
        this.errorMessage.set(null);
      });
    });
  }

  submit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.auth
      .login(this.email, this.password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.password = '';
          // The new session may itself owe a password change.
          if (res.user.mustChangePassword) {
            this.reauth.open('password');
            return;
          }
          this.reauth.close();
          this.toast.show(this.dict().admin.reauthDone);
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          const dict = this.dict();
          this.errorMessage.set(err.status === 429 ? dict.admin.loginRateLimited : dict.admin.loginError);
        },
      });
  }

  /** The change was made in the other tab: refresh this tab's session state, which also clears the guard's flag. */
  passwordChanged(): void {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.auth
      .refreshMe()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (me) => {
          this.submitting.set(false);
          if (me.mustChangePassword) {
            this.errorMessage.set(this.dict().admin.reauthPassStill);
            return;
          }
          this.reauth.close();
          this.toast.show(this.dict().admin.reauthDone);
        },
        error: () => {
          // GET /me failed: the session itself is gone — sign in instead.
          this.submitting.set(false);
          this.reauth.open('login');
        },
      });
  }
}
