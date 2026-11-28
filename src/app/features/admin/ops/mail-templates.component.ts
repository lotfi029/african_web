import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { registerUnsavedWork } from '../../../core/unsaved-work.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMailTemplate } from '../../../core/api-types.admin';

interface PreviewResult {
  subject: string;
  html: string;
  text: string;
}

/** `admin/mail/templates` — Markdown-editor-style split view isn't right
 * here (plain textareas, not Markdown source — the body is the literal
 * email text with `{{variable}}` tokens the backend substitutes), but
 * the same live-preview instinct applies via `POST
 * .../:key/preview`, which renders with the admin's own typed-in
 * sample values. `UNKNOWN_VARIABLE` (ground truth: "must name the bad
 * variable") comes back as a normal backend error on save — the
 * message map already handles it. */
@Component({
  selector: 'app-admin-mail-templates',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.mailTemplates }}</h1>
      </div>
    </div>
    @if (editing(); as tpl) {
      <div class="edbox">
        <h3>{{ tpl.nameAr }}</h3>
        <form class="edgrid" (ngSubmit)="save(tpl)">
          <label class="chk"><input type="checkbox" [(ngModel)]="enabled" name="isEnabled" /> {{ dict().admin.mailEnabledCol }}</label>
          <div class="field">
            <label>{{ dict().admin.mailVars }}</label>
            <input type="text" [value]="tpl.variables.join(', ')" disabled dir="ltr" />
          </div>
          <div class="field">
            <label for="subjectAr">{{ dict().admin.mailSubjectAr }}</label>
            <input id="subjectAr" [(ngModel)]="subjectAr" name="subjectAr" />
          </div>
          <div class="field">
            <label for="subjectEn">{{ dict().admin.mailSubjectEn }}</label>
            <input id="subjectEn" dir="ltr" [(ngModel)]="subjectEn" name="subjectEn" />
          </div>
          <div class="field full">
            <label for="bodyAr">{{ dict().admin.fBodyAr }}</label>
            <textarea id="bodyAr" class="ta-tall" [(ngModel)]="bodyAr" name="bodyAr"></textarea>
          </div>
          <div class="field full">
            <label for="bodyEn">{{ dict().admin.fBodyEn }}</label>
            <textarea id="bodyEn" dir="ltr" class="ta-tall" [(ngModel)]="bodyEn" name="bodyEn"></textarea>
          </div>
          <div class="full row">
            <button class="btn btn-primary sm" type="submit">{{ dict().admin.save }}</button>
            <button class="btn btn-quiet sm" type="button" (click)="preview(tpl)">{{ dict().admin.mdPreview }}</button>
            <button class="btn btn-ghost sm" type="button" (click)="editing.set(null)">{{ dict().admin.cancel }}</button>
          </div>
        </form>
        @if (previewResult(); as p) {
          <div class="panel mt-16">
            <h3>{{ p.subject }}</h3>
            <div class="prose" [innerHTML]="p.html"></div>
          </div>
        }
      </div>
    }
    <div class="panel">
      <div class="tblw">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ dict().admin.mailKey }}</th>
              <th>{{ dict().admin.fName }}</th>
              <th>{{ dict().admin.mailEnabledCol }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (t of templates(); track t.id) {
              <tr>
                <td class="mono">{{ t.key }}</td>
                <td>{{ t.nameAr }}</td>
                <td><span class="pill" [class.ok]="t.isEnabled" [class.draft]="!t.isEnabled">{{ t.isEnabled ? dict().admin.pub : dict().admin.draft }}</span></td>
                <td><button type="button" class="btn btn-quiet xs" (click)="openEdit(t)">{{ dict().admin.edit }}</button></td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- <760px fallback (plan P8) — same gap as users.component.ts. -->
      <div class="rows">
        @for (t of templates(); track t.id) {
          <div class="row-card">
            <div class="rc-head">
              <span class="rc-title">{{ t.nameAr }}</span>
              <span class="pill" [class.ok]="t.isEnabled" [class.draft]="!t.isEnabled">{{ t.isEnabled ? dict().admin.pub : dict().admin.draft }}</span>
            </div>
            <div class="rc-field">
              <span class="rc-label">{{ dict().admin.mailKey }}:</span>
              <span class="rc-value mono">{{ t.key }}</span>
            </div>
            <div class="rc-foot">
              <div class="acts">
                <button type="button" class="btn btn-quiet xs" (click)="openEdit(t)">{{ dict().admin.edit }}</button>
              </div>
            </div>
          </div>
        }
        @if (!templates().length) {
          <p class="muted">{{ dict().admin.nothing }}</p>
        }
      </div>
    </div>
  `,
})
export class AdminMailTemplatesComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly templates = signal<AdminMailTemplate[]>([]);
  readonly editing = signal<AdminMailTemplate | null>(null);
  readonly previewResult = signal<PreviewResult | null>(null);

  enabled = false;
  subjectAr = '';
  subjectEn = '';
  bodyAr = '';
  bodyEn = '';

  constructor() {
    // Review W2: a 401/403 on save re-prompts in place instead of navigating away from this draft.
    registerUnsavedWork(() => this.templateDirty());
    this.load();
  }

  load(): void {
    this.api
      .raw<AdminMailTemplate[]>('get', '/mail/templates')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.templates.set(res));
  }

  openEdit(tpl: AdminMailTemplate): void {
    this.enabled = tpl.isEnabled;
    this.subjectAr = tpl.subjectAr;
    this.subjectEn = tpl.subjectEn ?? '';
    this.bodyAr = tpl.bodyAr;
    this.bodyEn = tpl.bodyEn ?? '';
    this.previewResult.set(null);
    this.editing.set(tpl);
  }

  /** Review W2: the open template differs from what was loaded. */
  templateDirty(): boolean {
    const tpl = this.editing();
    if (!tpl) return false;
    return (
      this.enabled !== tpl.isEnabled ||
      this.subjectAr !== tpl.subjectAr ||
      this.subjectEn !== (tpl.subjectEn ?? '') ||
      this.bodyAr !== tpl.bodyAr ||
      this.bodyEn !== (tpl.bodyEn ?? '')
    );
  }

  save(tpl: AdminMailTemplate): void {
    this.api
      .raw<AdminMailTemplate>('put', `/mail/templates/${tpl.key}`, {
        nameAr: tpl.nameAr,
        nameEn: tpl.nameEn,
        subjectAr: this.subjectAr,
        subjectEn: this.subjectEn || null,
        bodyAr: this.bodyAr,
        bodyEn: this.bodyEn || null,
        isEnabled: this.enabled,
      })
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

  preview(tpl: AdminMailTemplate): void {
    const vars = Object.fromEntries(tpl.variables.map((v) => [v, `[${v}]`]));
    this.api
      .raw<PreviewResult>('post', `/mail/templates/${tpl.key}/preview`, { vars, locale: this.localeSvc.locale() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.previewResult.set(res),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
