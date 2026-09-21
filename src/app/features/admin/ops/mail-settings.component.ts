import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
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
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.mailSettings }}</h1>
      </div>
    </div>
    @if (loaded()) {
      <div class="panel">
        <form class="edgrid" (ngSubmit)="save()">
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
          </div>
          <div class="field">
            <label for="port">{{ dict().admin.mailPort }}</label>
            <input id="port" type="number" dir="ltr" [(ngModel)]="port" name="port" />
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
          </div>
          <div class="field">
            <label for="replyTo">{{ dict().admin.mailReplyTo }}</label>
            <input id="replyTo" type="email" dir="ltr" [(ngModel)]="replyTo" name="replyTo" />
          </div>
          <div class="field">
            <label for="notifyEmail">{{ dict().admin.mailNotify }}</label>
            <input id="notifyEmail" type="email" dir="ltr" [(ngModel)]="notifyEmail" name="notifyEmail" />
          </div>
          <div class="full">
            <button class="btn btn-primary sm" type="submit">{{ dict().admin.save }}</button>
          </div>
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
        this.fromNameAr = res.fromNameAr ?? '';
        this.fromNameEn = res.fromNameEn ?? '';
        this.fromEmail = res.fromEmail ?? '';
        this.replyTo = res.replyTo ?? '';
        this.notifyEmail = res.notifyEmail ?? '';
        this.testTo = res.notifyEmail ?? '';
        this.loaded.set(true);
      });
  }

  save(): void {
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
    this.api
      .raw<AdminMailSettings>('put', '/mail/settings', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.password = '';
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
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
