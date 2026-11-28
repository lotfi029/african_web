import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { registerUnsavedWork } from '../../../core/unsaved-work.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import { stableStringify } from '../../../core/dirty-check';
import { fieldErrorsFrom } from '../../../core/api-field-errors';
import { SaveBarComponent } from '../../../shared/ui/save-bar/save-bar.component';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMailSettings } from '../../../core/api-types.admin';

/** `admin/mail/settings` — `GET` never returns the password, only
 * `passwordIsSet` (`mail-settings.service.ts`'s own `get()` reshape,
 * `passwordEncrypted` has `select:false` plus an explicit delete after
 * any write — confirmed at the source, not inferred). The password
 * field here is therefore write-only: left empty, nothing changes; a
 * value replaces it. */
@Component({
  selector: 'app-admin-mail-settings',
  imports: [FormsModule, SaveBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.mailSettings }}</h1>
      </div>
    </div>
    @if (loaded()) {
      <div class="panel">
        <!-- C5 (docs/39 P2 item 13): (input)/(change) on the form itself,
             not on every one of the 12 fields individually -- native
             input/change events bubble, and by the time either reaches
             this listener, [(ngModel)] has already written the new value
             onto its class field, so re-snapshotting here sees it. -->
        <form class="edgrid" (ngSubmit)="save()" (input)="checkDirty()" (change)="checkDirty()">
          <label class="chk"><input type="checkbox" [(ngModel)]="isEnabled" name="isEnabled" /> {{ dict().admin.mailEnabled }}</label>
          <div class="field">
            <label for="driver">{{ dict().admin.mailDriver }}</label>
            <select id="driver" [(ngModel)]="driver" name="driver">
              <option value="log">log</option>
              <option value="smtp">smtp</option>
            </select>
          </div>
          <div class="field">
            <label for="host">{{ dict().admin.mailHost }}</label>
            <input id="host" dir="ltr" [(ngModel)]="host" name="host" />
            @if (fieldErrors().has('host')) {
              <span class="field-error">{{ dict().admin.invalidField }}</span>
            }
          </div>
          <div class="field">
            <label for="port">{{ dict().admin.mailPort }}</label>
            <input id="port" type="number" dir="ltr" [(ngModel)]="port" name="port" />
            @if (fieldErrors().has('port')) {
              <span class="field-error">{{ dict().admin.invalidField }}</span>
            }
          </div>
          <div class="field">
            <label for="encryption">{{ dict().admin.mailEncryption }}</label>
            <select id="encryption" [(ngModel)]="encryption" name="encryption">
              <option value="none">none</option>
              <option value="tls">tls</option>
              <option value="starttls">starttls</option>
            </select>
          </div>
          <div class="field">
            <label for="username">{{ dict().admin.mailUsername }}</label>
            <input id="username" dir="ltr" [(ngModel)]="username" name="username" />
          </div>
          <div class="field">
            <label for="password">{{ dict().admin.fPassword }}</label>
            <input id="password" type="password" dir="ltr" [(ngModel)]="password" name="password" [placeholder]="settings()?.passwordIsSet ? dict().admin.mailPasswordSet : ''" />
          </div>
          <div class="field">
            <label for="fromNameAr">{{ dict().admin.mailFromNameAr }}</label>
            <input id="fromNameAr" [(ngModel)]="fromNameAr" name="fromNameAr" />
          </div>
          <div class="field">
            <label for="fromNameEn">{{ dict().admin.mailFromNameEn }}</label>
            <input id="fromNameEn" dir="ltr" [(ngModel)]="fromNameEn" name="fromNameEn" />
          </div>
          <div class="field">
            <label for="fromEmail">{{ dict().admin.mailFromEmail }}</label>
            <input id="fromEmail" type="email" dir="ltr" [(ngModel)]="fromEmail" name="fromEmail" />
            @if (fieldErrors().has('fromEmail')) {
              <span class="field-error">{{ dict().admin.invalidField }}</span>
            }
          </div>
          <div class="field">
            <label for="replyTo">{{ dict().admin.mailReplyTo }}</label>
            <input id="replyTo" type="email" dir="ltr" [(ngModel)]="replyTo" name="replyTo" />
            @if (fieldErrors().has('replyTo')) {
              <span class="field-error">{{ dict().admin.invalidField }}</span>
            }
          </div>
          <div class="field">
            <label for="notifyEmail">{{ dict().admin.mailNotify }}</label>
            <input id="notifyEmail" type="email" dir="ltr" [(ngModel)]="notifyEmail" name="notifyEmail" />
            @if (fieldErrors().has('notifyEmail')) {
              <span class="field-error">{{ dict().admin.invalidField }}</span>
            }
          </div>
          @if (dirty()) {
            <div class="full">
              <app-admin-save-bar [submitting]="submitting()" (revert)="revert()" />
            </div>
          } @else {
            <div class="full">
              <button class="btn btn-primary sm" type="submit" [disabled]="submitting()">{{ dict().admin.save }}</button>
            </div>
          }
        </form>
      </div>
      <div class="panel">
        <h3>{{ dict().admin.testMail }}</h3>
        @if (settings(); as s) {
          <p class="hint">{{ dict().admin.lastTest }}: {{ s.lastTestAt ?? '—' }} · {{ s.lastTestOk === null ? '—' : s.lastTestOk ? 'OK' : s.lastTestError }}</p>
        }
        <div class="field mw-320">
          <label for="testTo">{{ dict().admin.testMailTo }}</label>
          <input id="testTo" type="email" dir="ltr" [(ngModel)]="testTo" name="testTo" />
        </div>
        <button type="button" class="btn btn-quiet sm mt-16" (click)="sendTest()">{{ dict().admin.testMail }}</button>
      </div>
    }
  `,
})
export class AdminMailSettingsComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly loaded = signal(false);
  readonly settings = signal<AdminMailSettings | null>(null);
  readonly submitting = signal(false);
  readonly fieldErrors = signal<ReadonlySet<string>>(new Set());

  // C5: this form uses plain [(ngModel)]-bound class fields, not signals
  // (12 fields; converting them all just for a dirty check is a bigger,
  // riskier change than this pass calls for) -- `dirty` is instead a
  // signal recomputed by checkDirty(), called from (input)/(change) on
  // the <form> itself in the template.
  readonly dirty = signal(false);
  private snapshot = '';

  isEnabled = false;
  driver: 'smtp' | 'log' = 'log';
  host = '';
  port: number | null = null;
  encryption: 'none' | 'tls' | 'starttls' = 'starttls';
  username = '';
  password = '';
  fromNameAr = '';
  fromNameEn = '';
  fromEmail = '';
  replyTo = '';
  notifyEmail = '';
  testTo = '';

  constructor() {
    // Review W2: a 401/403 on save re-prompts in place instead of navigating away from this draft.
    registerUnsavedWork(() => this.dirty());
    this.load();
  }

  private snapshotOf(): string {
    return stableStringify([
      this.isEnabled,
      this.driver,
      this.host,
      this.port,
      this.encryption,
      this.username,
      this.password,
      this.fromNameAr,
      this.fromNameEn,
      this.fromEmail,
      this.replyTo,
      this.notifyEmail,
    ]);
  }

  checkDirty(): void {
    this.dirty.set(this.snapshotOf() !== this.snapshot);
  }

  /** Discards edits back to the last-loaded values by simply re-fetching
   * (docs/39 P2 item 13's own "تراجع عن التغييرات") -- also picks up
   * anything changed server-side since this screen loaded. */
  revert(): void {
    this.load();
  }

  private load(): void {
    this.api
      .raw<AdminMailSettings>('get', '/mail/settings')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.settings.set(res);
        this.isEnabled = res.isEnabled;
        this.driver = res.driver;
        this.host = res.host ?? '';
        this.port = res.port;
        this.encryption = res.encryption;
        this.username = res.username ?? '';
        this.password = '';
        this.fromNameAr = res.fromNameAr ?? '';
        this.fromNameEn = res.fromNameEn ?? '';
        this.fromEmail = res.fromEmail ?? '';
        this.replyTo = res.replyTo ?? '';
        this.notifyEmail = res.notifyEmail ?? '';
        this.testTo = res.notifyEmail ?? '';
        this.loaded.set(true);
        this.snapshot = this.snapshotOf();
        this.dirty.set(false);
        // A fresh load (including via revert()) supersedes any error from
        // a previous submit -- found live: revert() left a stale
        // "invalid" marker under fromEmail/port after loading back the
        // real, valid, saved values.
        this.fieldErrors.set(new Set());
      });
  }

  save(): void {
    if (this.submitting()) return;
    this.fieldErrors.set(new Set());
    const body: Record<string, unknown> = {
      isEnabled: this.isEnabled,
      driver: this.driver,
      host: this.host || null,
      port: this.port || null,
      encryption: this.encryption,
      username: this.username || null,
      fromNameAr: this.fromNameAr || null,
      fromNameEn: this.fromNameEn || null,
      fromEmail: this.fromEmail || null,
      replyTo: this.replyTo || null,
      notifyEmail: this.notifyEmail || null,
    };
    if (this.password) body['password'] = this.password;
    this.submitting.set(true);
    this.api
      .raw<AdminMailSettings>('put', '/mail/settings', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.password = '';
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          this.fieldErrors.set(fieldErrorsFrom(err.error));
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  sendTest(): void {
    this.api
      .raw<void>('post', '/mail/test', { to: this.testTo })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => {
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
          this.load();
        },
      });
  }
}
