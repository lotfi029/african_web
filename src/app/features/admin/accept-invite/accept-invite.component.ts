import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { LogoComponent } from '../../../shared/ui/logo/logo.component';
import { AdminGuestShellComponent } from '../../../layout/admin-guest-shell/admin-guest-shell.component';

/** Plan B1 / FR-A-09: invite link valid 48h, set by the invited user
 * themselves — an admin never types another user's password. */
@Component({
  selector: 'app-admin-accept-invite',
  imports: [FormsModule, RouterLink, LogoComponent, AdminGuestShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-admin-guest-shell>
      <div class="box">
        <div class="lg"><app-logo /></div>
        <h1>{{ dict().admin.acceptT }}</h1>
        @if (done()) {
          <p>{{ dict().admin.acceptDone }}</p>
          <p class="mt-16"><a class="btn btn-primary" routerLink="/admin/login">{{ dict().admin.login }}</a></p>
        } @else {
          <form class="form" (ngSubmit)="submit(f)" #f="ngForm">
            <div class="field">
              <label for="ap">{{ dict().admin.newPass }}</label>
              <input id="ap" name="password" type="password" autocomplete="new-password" minlength="8" [(ngModel)]="password" required />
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
export class AcceptInviteComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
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
      .raw<void>('post', `/auth/accept/${this.token()}`, { password: this.password })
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
