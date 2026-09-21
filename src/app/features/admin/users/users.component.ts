import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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

/**
 * `admin/users` (menu key `editors`) — plan B7. `GET admin/users`
 * returns a bare array, not the usual `{data,total,page,limit}` envelope
 * (confirmed: no page/limit params on `UsersController_findAll` at all)
 * — the only kernel-shaped screen in this dashboard that doesn't use
 * `AdminApiService.list()`. No `POST admin/users` exists either — every
 * new account goes through `POST admin/auth/invite` (B1), never a
 * generic create.
 */
@Component({
  selector: 'app-admin-users',
  imports: [FormsModule, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.editors }}</h1>
      </div>
      <button type="button" class="btn btn-primary sm" (click)="openInvite()">+ {{ dict().admin.add }}</button>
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
          </div>
          <div class="field">
            <label for="uRole">{{ dict().admin.fRole }}</label>
            <select id="uRole" [(ngModel)]="editRole" name="role" [disabled]="user.id === auth.user()?.id">
              <option value="editor">{{ dict().admin.roleEditor }}</option>
              <option value="admin">{{ dict().admin.roleAdmin }}</option>
            </select>
          </div>
          <div class="field">
            <label class="chk"><input type="checkbox" [(ngModel)]="editLocked" name="isLocked" [disabled]="user.id === auth.user()?.id" /> {{ dict().admin.lockedBadge }}</label>
          </div>
          <div class="full row">
            <button class="btn btn-primary sm" type="submit">{{ dict().admin.save }}</button>
            <button class="btn btn-ghost sm" type="button" (click)="editing.set(null)">{{ dict().admin.cancel }}</button>
          </div>
        </form>
      </div>
    }

    <div class="panel">
      <div class="tblw">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ dict().admin.fName }}</th>
              <th>{{ dict().admin.fEmail }}</th>
              <th>{{ dict().admin.fRole }}</th>
              <th></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (u of users(); track u.id) {
              <tr>
                <td><b class="fw-600">{{ u.name }}</b></td>
                <td class="mono fs-86" dir="ltr">{{ u.email }}</td>
                <td><span class="tagx">{{ u.role === 'admin' ? dict().admin.roleAdmin : dict().admin.roleEditor }}</span></td>
                <td>@if (u.isLocked) { <span class="pill warn">{{ dict().admin.lockedBadge }}</span> }</td>
                <td>
                  <div class="acts">
                    <button type="button" class="btn btn-quiet xs" (click)="openEdit(u)">{{ dict().admin.edit }}</button>
                    <button type="button" class="btn btn-danger xs" [disabled]="u.id === auth.user()?.id" (click)="askDelete(u)">{{ dict().admin.del }}</button>
                  </div>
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
            <div class="rc-foot">
              <div class="acts">
                <button type="button" class="btn btn-quiet xs" (click)="openEdit(u)">{{ dict().admin.edit }}</button>
                <button type="button" class="btn btn-danger xs" [disabled]="u.id === auth.user()?.id" (click)="askDelete(u)">{{ dict().admin.del }}</button>
              </div>
            </div>
          </div>
        }
        @if (!users().length) {
          <p class="muted">{{ dict().admin.nothing }}</p>
        }
      </div>
    </div>

    <app-dialog [open]="inviting()" [heading]="dict().admin.inviteT" (close)="inviting.set(false)">
      <form class="form" (ngSubmit)="sendInvite()">
        <div class="field">
          <label for="iName">{{ dict().admin.fName }}</label>
          <input id="iName" [(ngModel)]="inviteName" name="name" required />
        </div>
        <div class="field">
          <label for="iEmail">{{ dict().admin.fEmail }}</label>
          <input id="iEmail" type="email" dir="ltr" [(ngModel)]="inviteEmail" name="email" required />
        </div>
        <div class="field">
          <label for="iRole">{{ dict().admin.fRole }}</label>
          <select id="iRole" [(ngModel)]="inviteRole" name="role">
            <option value="editor">{{ dict().admin.roleEditor }}</option>
            <option value="admin">{{ dict().admin.roleAdmin }}</option>
          </select>
        </div>
        <div class="row">
          <button class="btn btn-primary sm" type="submit">{{ dict().admin.save }}</button>
          <button class="btn btn-ghost sm" type="button" (click)="inviting.set(false)">{{ dict().admin.cancel }}</button>
        </div>
      </form>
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

  readonly editing = signal<AdminUser | null>(null);
  editName = '';
  editEmail = '';
  editRole: 'admin' | 'editor' = 'editor';
  editLocked = false;

  readonly inviting = signal(false);
  inviteName = '';
  inviteEmail = '';
  inviteRole: 'admin' | 'editor' = 'editor';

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
    this.editLocked = user.isLocked;
    this.editing.set(user);
  }

  saveEdit(user: AdminUser): void {
    const isSelf = user.id === this.auth.user()?.id;
    const body: Record<string, unknown> = { name: this.editName };
    if (!isSelf) {
      body['email'] = this.editEmail;
      body['role'] = this.editRole;
      body['isLocked'] = this.editLocked;
    }
    this.api
      .raw<AdminUser>('patch', `/users/${user.id}`, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.editing.set(null);
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  openInvite(): void {
    this.inviteName = '';
    this.inviteEmail = '';
    this.inviteRole = 'editor';
    this.inviting.set(true);
  }

  sendInvite(): void {
    this.api
      .raw<void>('post', '/auth/invite', { email: this.inviteEmail, name: this.inviteName, role: this.inviteRole })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.inviting.set(false);
          this.toast.show(this.dict().admin.invited);
          this.load();
        },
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
