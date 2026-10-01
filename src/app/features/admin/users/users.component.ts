import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminUser } from '../../../core/api-types.admin';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { PasswordFieldComponent } from './password-field.component';
import { userFormErrors } from './user-errors';

/**
 * `admin/users` (menu key `editors`) — plan B7. `GET admin/users`
 * returns a bare array, not the usual `{data,total,page,limit}` envelope
 * (confirmed: no page/limit params on `UsersController_findAll` at all)
 * — the only kernel-shaped screen in this dashboard that doesn't use
 * `AdminApiService.list()`. Doc 50 §6: a new account is `POST admin/users`
 * with `mode` — a password set now, or an invite (doc 49 D).
 */
@Component({
  selector: 'app-admin-users',
  imports: [FormsModule, DialogComponent, NgTemplateOutlet, RouterLink, PasswordFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.editors }}</h1>
      </div>
      <button type="button" class="btn btn-primary sm" (click)="openCreate()">+ {{ u().add }}</button>
    </div>

    @if (editing(); as user) {
      <div class="edbox">
        <h3>{{ dict().admin.editT }}</h3>
        <form class="edgrid" (ngSubmit)="saveEdit(user)">
          <div class="field">
            <label for="uName">{{ dict().admin.fName }}</label>
            <input id="uName" [(ngModel)]="editName" name="name" required />
          </div>
          <div class="field">
            <label for="uEmail">{{ dict().admin.fEmail }}</label>
            <input id="uEmail" type="email" dir="ltr" [(ngModel)]="editEmail" name="email" [disabled]="user.id === auth.user()?.id" required />
            @if (editErrors()['email']; as e) {
              <span class="field-error" role="alert">{{ e }}</span>
            }
          </div>
          <div class="field">
            <label for="uRole">{{ dict().admin.fRole }}</label>
            <select id="uRole" [(ngModel)]="editRole" name="role" [disabled]="user.id === auth.user()?.id">
              <option value="editor">{{ dict().admin.roleEditor }}</option>
              <option value="admin">{{ dict().admin.roleAdmin }}</option>
            </select>
          </div>
          <!-- Doc 50 §6.2: another user's password, optional; never your own here. -->
          <fieldset class="full pw-set">
            <legend>{{ u().setPassT }}</legend>
            @if (user.id === auth.user()?.id) {
              <p class="hint">{{ u().selfPassHint }} <a routerLink="/admin/account/password">{{ u().selfPassLink }}</a></p>
            } @else {
              <app-password-field fieldId="uPass" [label]="dict().admin.newPass" [(value)]="editPassword" [identity]="{ name: editName, email: editEmail }" [error]="editErrors()['password'] ?? null" />
              @if (editPassword()) {
                <label class="chk"><input type="checkbox" [(ngModel)]="editMustChange" name="mustChange" /> {{ u().mustChange }}</label>
                <label class="chk"><input type="checkbox" [(ngModel)]="editRevoke" name="revoke" /> {{ u().revokeAll }}</label>
              }
            }
          </fieldset>
          <div class="full row">
            <button class="btn btn-primary sm" type="submit">{{ dict().admin.save }}</button>
            <button class="btn btn-ghost sm" type="button" (click)="editing.set(null)">{{ dict().admin.cancel }}</button>
          </div>
        </form>
      </div>
    }

    @let t = u();
    <ng-template #actions let-u>
      <div class="acts">
        <button type="button" class="btn btn-quiet xs" (click)="openEdit(u)">{{ dict().admin.edit }}</button>
        @if (u.invitePending) {
          <button type="button" class="btn btn-quiet xs" (click)="resendInvite(u)">{{ t.resend }}</button>
        }
        @if (u.id !== auth.user()?.id) {
          <button type="button" class="btn btn-quiet xs" (click)="lockTarget.set(u)">{{ u.isLocked ? t.unlock : t.lock }}</button>
        }
        <button type="button" class="btn btn-danger xs" [disabled]="u.id === auth.user()?.id" (click)="askDelete(u)">{{ dict().admin.del }}</button>
      </div>
    </ng-template>

    <div class="panel">
      <div class="tblw">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ dict().admin.fName }}</th>
              <th>{{ dict().admin.fEmail }}</th>
              <th>{{ dict().admin.fRole }}</th>
              <th>{{ t.status }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (u of users(); track u.id) {
              <tr>
                <td><b class="fw-600">{{ u.name }}</b></td>
                <td class="mono fs-86" dir="ltr">{{ u.email }}</td>
                <td><span class="tagx">{{ u.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span></td>
                <td>
                  @if (u.isLocked) {
                    <span class="pill warn">{{ dict().admin.lockedBadge }}</span>
                  }
                  @if (u.invitePending) {
                    <span class="pill">{{ t.pending }}</span>
                  }
                </td>
                <td>
                  <ng-container *ngTemplateOutlet="actions; context: { $implicit: u }" />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- <760px fallback (plan P8) — .tblw alone renders nothing below
           760px (admin.css's .tbl/.rows swap), which this hand-rolled
           screen never had, unlike every kernel screen's
           collection-table.component.ts. -->
      <div class="rows">
        @for (u of users(); track u.id) {
          <div class="row-card">
            <div class="rc-head">
              <span class="rc-title">{{ u.name }}</span>
              @if (u.isLocked) {
                <span class="pill warn">{{ dict().admin.lockedBadge }}</span>
              }
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fEmail }}:</span>
              <span class="rc-value mono">{{ u.email }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.fRole }}:</span>
              <span class="rc-value">{{ u.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span>
            </div>
            @if (u.invitePending) {
              <div class="rc-field"><span class="pill">{{ t.pending }}</span></div>
            }
            <div class="rc-foot">
              <ng-container *ngTemplateOutlet="actions; context: { $implicit: u }" />
            </div>
          </div>
        }
        @if (!users().length) {
          <p class="muted">{{ dict().admin.nothing }}</p>
        }
      </div>
    </div>

    <!-- Doc 50 §6.1: one form, two ways in — a password set now, or an email invite. -->
    <app-dialog [open]="creating()" [heading]="t.newT" (close)="creating.set(false)">
      <form class="form" (ngSubmit)="create()">
        <div class="field">
          <label for="nName">{{ dict().admin.fName }}</label>
          <input id="nName" [(ngModel)]="newName" name="name" required />
          @if (createErrors()['name']; as e) {
            <span class="field-error" role="alert">{{ e }}</span>
          }
        </div>
        <div class="field">
          <label for="nEmail">{{ dict().admin.fEmail }}</label>
          <input id="nEmail" type="email" dir="ltr" [(ngModel)]="newEmail" name="email" required [attr.aria-invalid]="!!createErrors()['email'] || null" />
          @if (createErrors()['email']; as e) {
            <span class="field-error" role="alert">{{ e }}</span>
          }
        </div>
        <div class="field">
          <label for="nRole">{{ dict().admin.fRole }}</label>
          <select id="nRole" [(ngModel)]="newRole" name="role">
            <option value="editor">{{ dict().admin.roleEditor }}</option>
            <option value="admin">{{ dict().admin.roleAdmin }}</option>
          </select>
        </div>
        <fieldset class="field mode" role="radiogroup">
          <legend>{{ t.accessT }}</legend>
          <label class="chk"><input type="radio" name="mode" value="password" [(ngModel)]="newMode" /> {{ t.modePassword }}</label>
          <label class="chk"><input type="radio" name="mode" value="invite" [(ngModel)]="newMode" /> {{ t.modeInvite }}</label>
        </fieldset>
        @if (newMode === 'password') {
          <app-password-field fieldId="nPass" [label]="dict().admin.fPassword" [(value)]="newPassword" [identity]="{ name: newName, email: newEmail }" [error]="createErrors()['password'] ?? null" />
          <label class="chk"><input type="checkbox" [(ngModel)]="newMustChange" name="mustChange" /> {{ t.mustChange }}</label>
          <label class="chk"><input type="checkbox" [(ngModel)]="newNotify" name="notify" /> {{ t.notify }}</label>
          <span class="hint">{{ t.notifyHint }}</span>
        } @else {
          <p class="hint">{{ t.inviteHint }}</p>
        }
        @if (createErrors()['_']; as e) {
          <p class="field-error" role="alert">{{ e }}</p>
        }
        <div class="row">
          <button class="btn btn-primary sm" type="submit" [disabled]="busy()">{{ dict().admin.save }}</button>
          <button class="btn btn-ghost sm" type="button" (click)="creating.set(false)">{{ dict().admin.cancel }}</button>
        </div>
      </form>
    </app-dialog>

    <app-dialog [open]="lockTarget() !== null" [heading]="lockTarget()?.isLocked ? t.unlockT : t.lockT" (close)="lockTarget.set(null)">
      <p>{{ lockTarget()?.isLocked ? t.unlockP : t.lockP }}</p>
      @if (lockTarget(); as l) {
        <p class="mt-10 fw-600">{{ l.name }} — <span dir="ltr">{{ l.email }}</span></p>
      }
      <div class="row mt-18">
        <button type="button" class="btn btn-primary sm" (click)="confirmLock()">{{ lockTarget()?.isLocked ? t.unlock : t.lock }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="lockTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>

    <app-dialog [open]="deleteTarget() !== null" [heading]="dict().admin.confirmT" (close)="deleteTarget.set(null)">
      <p>{{ dict().admin.confirmP }}</p>
      @if (deleteTarget(); as t) {
        <p class="mt-10 fw-600">{{ t.name }}</p>
      }
      <div class="row mt-18">
        <button type="button" class="btn btn-danger sm" (click)="confirmDelete()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="deleteTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminUsersComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AdminAuthService);

  readonly dict = this.localeSvc.dict;
  readonly users = signal<AdminUser[]>([]);

  readonly u = computed(() => this.dict().admin.u);

  readonly editing = signal<AdminUser | null>(null);
  editName = '';
  editEmail = '';
  editRole: 'admin' | 'editor' = 'editor';
  readonly editPassword = signal('');
  editMustChange = true;
  editRevoke = true;
  readonly editErrors = signal<Record<string, string>>({});

  readonly creating = signal(false);
  newName = '';
  newEmail = '';
  newRole: 'admin' | 'editor' = 'editor';
  newMode: 'password' | 'invite' = 'password';
  readonly newPassword = signal('');
  newMustChange = true;
  newNotify = true;
  readonly createErrors = signal<Record<string, string>>({});
  readonly busy = signal(false);

  readonly lockTarget = signal<AdminUser | null>(null);
  readonly deleteTarget = signal<AdminUser | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .raw<AdminUser[]>('get', '/users')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.users.set(res));
  }

  openEdit(user: AdminUser): void {
    this.editName = user.name;
    this.editEmail = user.email;
    this.editRole = user.role;
    this.editPassword.set('');
    this.editMustChange = true;
    this.editRevoke = true;
    this.editErrors.set({});
    this.editing.set(user);
  }

  /** Doc 50 §6.2: the profile, then — only when one was typed — the new password. */
  saveEdit(user: AdminUser): void {
    const isSelf = user.id === this.auth.user()?.id;
    const body: Record<string, unknown> = { name: this.editName };
    if (!isSelf) {
      body['email'] = this.editEmail;
      body['role'] = this.editRole;
    }
    const password = isSelf ? '' : this.editPassword();
    this.editErrors.set({});
    this.api
      .raw<AdminUser>('patch', `/users/${user.id}`, body)
      .pipe(
        switchMap(() =>
          password
            ? this.api.raw<AdminUser>('post', `/users/${user.id}/password`, { password, mustChangePassword: this.editMustChange, revokeSessions: this.editRevoke })
            : of(null),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.editing.set(null);
          this.toast.show(password ? this.u().passSet : this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => this.showErrors(err, this.editErrors),
      });
  }

  openCreate(): void {
    this.newName = '';
    this.newEmail = '';
    this.newRole = 'editor';
    this.newMode = 'password';
    this.newPassword.set('');
    this.newMustChange = true;
    this.newNotify = true;
    this.createErrors.set({});
    this.creating.set(true);
  }

  create(): void {
    if (this.busy()) return;
    const identity = { name: this.newName.trim(), email: this.newEmail.trim(), role: this.newRole };
    const body =
      this.newMode === 'password'
        ? { mode: 'password', ...identity, password: this.newPassword(), mustChangePassword: this.newMustChange, notify: this.newNotify }
        : { mode: 'invite', ...identity };
    this.busy.set(true);
    this.createErrors.set({});
    this.api
      .raw<AdminUser>('post', '/users', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.creating.set(false);
          this.toast.show(this.newMode === 'password' ? this.u().created : this.u().inviteSent);
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(false);
          this.showErrors(err, this.createErrors);
        },
      });
  }

  /** Field errors under their fields; anything else as a toast (e.g. 409 LAST_ADMIN). */
  private showErrors(err: ApiError, target: { set: (v: Record<string, string>) => void }): void {
    const fields = userFormErrors(err, this.u(), this.localeSvc.locale());
    if (Object.keys(fields).length) target.set(fields);
    else this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
  }

  /** Doc 50 §6.3: lock or unlock, after a confirm. */
  confirmLock(): void {
    const user = this.lockTarget();
    this.lockTarget.set(null);
    if (!user) return;
    const isLocked = !user.isLocked;
    this.api
      .raw<AdminUser>('patch', `/users/${user.id}`, { isLocked })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(isLocked ? this.u().locked : this.u().unlocked);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  resendInvite(user: AdminUser): void {
    this.api
      .raw<AdminUser>('post', `/users/${user.id}/resend-invite`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toast.show(this.u().resent),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  askDelete(user: AdminUser): void {
    this.deleteTarget.set(user);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.api
      .raw<void>('delete', `/users/${target.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.toast.show(this.dict().admin.deleted);
          this.load();
        },
        error: (err: ApiError) => {
          this.deleteTarget.set(null);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
