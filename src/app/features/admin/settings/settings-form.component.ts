import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import { stableStringify } from '../../../core/dirty-check';
import { fieldErrorsFrom } from '../../../core/api-field-errors';
import { SaveBarComponent } from '../../../shared/ui/save-bar/save-bar.component';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminSiteSettings } from '../../../core/api-types.admin';
import type { FieldDef } from '../kernel/collection-config';

type Section = 'hero' | 'gate' | 'general';

/**
 * `GET/PUT admin/settings` — the hero + gate + licence singleton (plan
 * Decision 1, resolved: one component, three routes).
 *
 * Three separate route paths ('hero', 'gate', 'settings') all point here
 * with a different `data.section`, rather than one route with a query
 * param or three separate components sharing a form group. That gets
 * correct side-nav active-highlighting for free (each is its own route,
 * not a query-param variant of one), and there's no shared-draft risk to
 * manage across tabs — each visit re-fetches the one singleton fresh and
 * PUTs back only that section's own fields (every `UpdateSiteSettingsDto`
 * field is optional, so a partial PUT is the intended shape, same as
 * every other admin PATCH in this app). `introSourceType`/`introEmbedUrl`
 * are shown read-only — server-resolved from `introSourceUrl`, never
 * client-set (same asset-field deferral to plan B5 as everywhere else:
 * a real "test this link" affordance is future work, not required to
 * prove the singleton read/write round-trip).
 */
@Component({
  selector: 'app-admin-settings-form',
  imports: [FormsModule, SaveBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ heading() }}</h1>
        <p>darafrica.org</p>
      </div>
    </div>
    @if (loaded()) {
      <div class="panel">
        <form class="edgrid" (ngSubmit)="submit()">
          @for (field of fields(); track field.name) {
            <div class="field" [class.full]="field.full">
              <label [for]="'s_' + field.name">{{ field.label }}</label>
              @if (field.kind === 'textarea') {
                <textarea [id]="'s_' + field.name" [attr.dir]="field.dir ?? null" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name"></textarea>
              } @else if (field.kind === 'readonly') {
                <input type="text" [value]="draft()[field.name] ?? '—'" disabled dir="ltr" />
              } @else {
                <input [id]="'s_' + field.name" type="text" [attr.dir]="field.dir ?? null" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name" />
              }
              @if (field.hint) {
                <span class="hint">{{ field.hint }}</span>
              }
              @if (fieldErrors().has(field.name)) {
                <span class="field-error">{{ dict().admin.invalidField }}</span>
              }
            </div>
          }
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
    }
  `,
})
export class AdminSettingsFormComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly section = toSignal(this.route.data.pipe(map((d) => d['section'] as Section)), { initialValue: 'general' as Section });

  readonly loaded = signal(false);
  readonly draft = signal<Record<string, unknown>>({});
  readonly submitting = signal(false);
  readonly fieldErrors = signal<ReadonlySet<string>>(new Set());

  // C5 (docs/39 P2 item 13): `null` means "nothing loaded to compare
  // against yet" -- dirty() is false in that state rather than comparing
  // against an empty object, which would make the form look dirty before
  // `load()`'s own response has even arrived.
  private readonly snapshot = signal<string | null>(null);
  readonly dirty = computed(() => {
    const snap = this.snapshot();
    return snap !== null && stableStringify(this.draft()) !== snap;
  });

  readonly heading = computed(() => {
    const a = this.dict().admin;
    return this.section() === 'hero' ? a.menu.hero : this.section() === 'gate' ? a.menu.gate : a.menu.settings;
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    if (this.section() === 'hero') {
      return [
        { name: 'heroTitleAr', label: a.fTitleAr, kind: 'text' },
        { name: 'heroTitleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr' },
        { name: 'taglineAr', label: a.fSumAr, kind: 'textarea', full: true },
        { name: 'taglineEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', full: true },
        { name: 'ctaLabelAr', label: 'CTA (عربي)', kind: 'text' },
        { name: 'ctaLabelEn', label: 'CTA (English)', kind: 'text', dir: 'ltr' },
        // docs/42 §4: where the CTA goes, per locale. The API accepts only
        // https:// (400 VALIDATION_FAILED otherwise, shown under the field
        // like any other issue); empty → null → the hero links the library.
        { name: 'ctaUrlAr', label: a.fCtaUrlAr, kind: 'text', dir: 'ltr', hint: a.fHttpsHint },
        { name: 'ctaUrlEn', label: a.fCtaUrlEn, kind: 'text', dir: 'ltr', hint: a.fHttpsHint },
        { name: 'videoTitleAr', label: a.fTitleAr, kind: 'text' },
        { name: 'videoTitleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr' },
        { name: 'introSourceUrl', label: a.fSourceUrl, kind: 'text', dir: 'ltr', hint: a.fEmbedNote, full: true },
        { name: 'introSourceType', label: a.fKind, kind: 'readonly' },
      ];
    }
    if (this.section() === 'gate') {
      return [
        { name: 'gateTitleAr', label: a.fTitleAr, kind: 'text' },
        { name: 'gateTitleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr' },
        { name: 'gateLedeAr', label: a.fSumAr, kind: 'textarea', full: true },
        { name: 'gateLedeEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', full: true },
      ];
    }
    const g = this.localeSvc.dict().govPage;
    return [
      { name: 'licenceNo', label: g.licNo, kind: 'text', dir: 'ltr' },
      { name: 'authorityAr', label: a.fNameAr, kind: 'text' },
      { name: 'authorityEn', label: a.fNameEn, kind: 'text', dir: 'ltr' },
      { name: 'foundedYear', label: a.fYear, kind: 'text', dir: 'ltr' },
    ];
  });

  constructor() {
    this.load();
  }

  private load(): void {
    this.api
      .raw<AdminSiteSettings>('get', '/settings')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.draft.set({ ...res });
        this.snapshot.set(stableStringify(res));
        // A fresh load (including via revert()) supersedes any error from
        // a previous submit -- found live on mail-settings.component.ts's
        // identical revert() path (same fix applied there).
        this.fieldErrors.set(new Set());
        this.loaded.set(true);
      });
  }

  set(name: string, value: unknown): void {
    this.draft.update((d) => ({ ...d, [name]: value }));
  }

  /** Discards edits back to the last-loaded values (docs/39 P2 item 13's
   * own "تراجع عن التغييرات") -- re-fetches rather than replaying an
   * in-memory copy, so it also reflects anything changed server-side
   * since this screen loaded. */
  revert(): void {
    this.load();
  }

  submit(): void {
    if (this.submitting()) return;
    this.fieldErrors.set(new Set());
    const body: Record<string, unknown> = {};
    for (const field of this.fields()) {
      if (field.kind === 'readonly') continue;
      body[field.name] = this.draft()[field.name] || null;
    }
    this.submitting.set(true);
    this.api
      .raw<AdminSiteSettings>('put', '/settings', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.draft.set({ ...res });
          this.snapshot.set(stableStringify(res));
          this.toast.show(this.dict().admin.saved);
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          this.fieldErrors.set(fieldErrorsFrom(err.error));
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
