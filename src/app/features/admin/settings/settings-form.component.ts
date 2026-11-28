import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { registerUnsavedWork } from '../../../core/unsaved-work.service';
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
import type { AdminLicence, AdminSiteLocation, AdminSiteSettings, PagedResult } from '../../../core/api-types.admin';
import { RouterLink } from '@angular/router';
import { MdFieldComponent } from '../kernel/md-field.component';
import { LocationCardComponent, type LocationChange } from './location-card.component';
import type { FieldDef } from '../kernel/collection-config';
import { AssetPickerComponent } from '../kernel/asset-picker.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { ImgComponent } from '../../../shared/ui/img/img.component';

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
  imports: [FormsModule, SaveBarComponent, RouterLink, MdFieldComponent, LocationCardComponent, AssetPickerComponent, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Doc 46 F4: the "edit in Licences" link is a real tap target.
  styles: `
    /* A hint under one field mustn't stretch the input beside it. */
    .edgrid {
      align-items: start;
    }
    .managed-hint a {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
    }
  `,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ heading() }}</h1>
        <p>africadawah.org</p>
      </div>
    </div>
    @if (loaded()) {
      <div class="panel">
        <form class="edgrid" (ngSubmit)="submit()">
          @for (field of fields(); track field.name) {
            <div class="field" [class.full]="field.full">
              <label [for]="'s_' + field.name">{{ field.label }}</label>
              @if (managed(field.name)) {
                <!-- Doc 46 F4: follows the primary licence; still sent unchanged on save. -->
                <input [id]="'s_' + field.name" type="text" [value]="draft()[field.name] ?? '—'" disabled [attr.dir]="field.dir ?? null" [attr.aria-describedby]="'s_' + field.name + '_m'" />
                <span class="hint managed-hint" [id]="'s_' + field.name + '_m'">{{ dict().admin.f46.managed }} · <a routerLink="/admin/licences">{{ dict().admin.f46.managedLink }}</a></span>
              } @else if (field.kind === 'textarea') {
                <textarea [id]="'s_' + field.name" [attr.dir]="field.dir ?? null" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name"></textarea>
              } @else if (field.kind === 'asset') {
                <!-- AFRICA-FIX-8: the hero video's thumbnail (filled from YouTube on save; replaceable). -->
                <div class="row g12 center">
                  <div class="thumb-box">
                    @if (assetFor(field.name); as asset) {
                      <app-img [publicId]="asset.publicId" [alt]="asset.altAr" />
                    }
                  </div>
                  <div class="row g6 wrap">
                    <button [id]="'s_' + field.name" type="button" class="btn btn-quiet xs" (click)="pickingField.set(field.name)">{{ draft()[field.name] ? dict().admin.replace : dict().admin.pick }}</button>
                    @if (draft()[field.name]) {
                      <button type="button" class="btn btn-danger xs" (click)="set(field.name, null)">{{ dict().admin.remove }}</button>
                    }
                    @if (field.name === 'introCoverAssetId' && draft()['introSourceType'] === 'youtube') {
                      <button type="button" class="btn btn-quiet xs" [disabled]="refreshing()" (click)="refreshCover()">{{ dict().admin.fetchYoutubeThumb }}</button>
                    }
                  </div>
                </div>
              } @else if (field.kind === 'readonly') {
                <input type="text" [value]="draft()[field.name] ?? '—'" disabled dir="ltr" />
              } @else {
                <input [id]="'s_' + field.name" type="text" [attr.dir]="field.dir ?? null" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name" />
              }
              @if (field.hint) {
                <span class="hint">{{ field.hint }}</span>
              }
              @if (fieldErrors().has(field.name)) {
                <span class="field-error">{{ fieldMessages()[field.name] ?? dict().admin.invalidField }}</span>
              }
            </div>
          }
          @if (section() === 'general') {
            <div class="full">
              <app-location-card [value]="loadedLocation()" (changed)="onLocation($event)" />
              @if (fieldErrors().has('location')) {
                <span class="field-error">{{ fieldMessages()['location'] ?? dict().admin.invalidField }}</span>
              }
            </div>
            <div class="field full">
              <app-md-field fieldId="s_donateNoteAr" name="donateNoteAr" [label]="dict().admin.f46.donateAr" [value]="$any(draft()['donateNoteAr'])" [countLabel]="dict().libPage.count" (valueChange)="set('donateNoteAr', $event)" />
            </div>
            <div class="field full">
              <app-md-field fieldId="s_donateNoteEn" name="donateNoteEn" [label]="dict().admin.f46.donateEn" [value]="$any(draft()['donateNoteEn'])" [countLabel]="dict().libPage.count" (valueChange)="set('donateNoteEn', $event)" />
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
      <app-asset-picker [open]="pickingField() !== null" kindFilter="image" (close)="pickingField.set(null)" (picked)="onPicked($event)" />
    }
  `,
})
export class AdminSettingsFormComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;
  readonly section = toSignal(this.route.data.pipe(map((d) => d['section'] as Section)), { initialValue: 'general' as Section });

  readonly loaded = signal(false);
  readonly draft = signal<Record<string, unknown>>({});
  readonly submitting = signal(false);
  readonly fieldErrors = signal<ReadonlySet<string>>(new Set());
  /** A problem's own message for the field it names (e.g. MANAGED_BY_LICENCE). */
  readonly fieldMessages = signal<Record<string, string>>({});

  /** Doc 46 F4: once a primary licence exists, these follow it. */
  private static readonly MANAGED = new Set(['licenceNo', 'authorityAr', 'authorityEn']);
  readonly hasPrimaryLicence = signal(false);
  /** What the location card starts from (the loaded value, not the draft). */
  readonly loadedLocation = signal<AdminSiteLocation | null>(null);
  private readonly locationValid = signal(true);

  /** The `kind:'asset'` field the picker dialog is open for, or null. */
  readonly pickingField = signal<string | null>(null);
  readonly refreshing = signal(false);

  assetFor(name: string) {
    return this.lookup.byId(this.draft()[name] as string | null | undefined);
  }

  onPicked(assetId: string | null): void {
    const field = this.pickingField();
    if (field) this.set(field, assetId);
    this.pickingField.set(null);
  }

  /** Re-downloads the thumbnail of the SAVED YouTube link; only that one field changes. */
  refreshCover(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.api
      .raw<AdminSiteSettings>('post', '/settings/intro-cover/refresh')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.refreshing.set(false);
          const id = res.introCoverAssetId ?? null;
          this.set('introCoverAssetId', id);
          const snap = this.snapshot();
          if (snap !== null) this.snapshot.set(stableStringify({ ...JSON.parse(snap), introCoverAssetId: id }));
          this.lookup.refresh();
          this.toast.show(this.dict().admin.saved);
        },
        error: (err: ApiError) => {
          this.refreshing.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  managed(name: string): boolean {
    return this.hasPrimaryLicence() && AdminSettingsFormComponent.MANAGED.has(name);
  }

  onLocation(change: LocationChange): void {
    this.locationValid.set(change.valid);
    if (change.valid) this.set('location', change.value);
  }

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
        { name: 'introCoverAssetId', label: a.fVideoCover, kind: 'asset', assetKind: 'image', hint: a.fVideoCoverHint, full: true },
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
    // Review W2: a 401/403 on save re-prompts in place instead of navigating away from this draft.
    registerUnsavedWork(() => this.dirty());
    this.load();
    this.api
      .list<PagedResult<AdminLicence>>('licences', { limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.hasPrimaryLicence.set(res.data.some((l) => l.isPrimary)), error: () => this.hasPrimaryLicence.set(false) });
  }

  private load(): void {
    this.api
      .raw<AdminSiteSettings>('get', '/settings')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.draft.set({ ...res });
        this.snapshot.set(stableStringify(res));
        this.loadedLocation.set(res.location ?? null);
        this.locationValid.set(true);
        this.fieldMessages.set({});
        // A fresh load (including via revert()) supersedes any error from
        // a previous submit -- found live on mail-settings.component.ts's
        // identical revert() path (same fix applied there).
        this.fieldErrors.set(new Set());
        this.loaded.set(true);
      });
    if (this.section() === 'hero') this.lookup.ensureLoaded();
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
    this.fieldMessages.set({});
    const body: Record<string, unknown> = {};
    for (const field of this.fields()) {
      if (field.kind === 'readonly') continue;
      body[field.name] = this.draft()[field.name] || null;
    }
    if (this.section() === 'general') {
      if (!this.locationValid()) {
        this.toast.show(this.dict().admin.f46.mapInvalid, true);
        return;
      }
      body['location'] = this.draft()['location'] ?? null;
      body['donateNoteAr'] = this.draft()['donateNoteAr'] || null;
      body['donateNoteEn'] = this.draft()['donateNoteEn'] || null;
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
          this.loadedLocation.set(res.location ?? null);
          // A new YouTube link may have brought a new thumbnail asset.
          if (this.section() === 'hero') this.lookup.refresh();
          this.toast.show(this.dict().admin.saved);
        },
        error: (err: ApiError) => {
          this.submitting.set(false);
          this.fieldErrors.set(fieldErrorsFrom(err.error));
          const named = (err.error as { field?: unknown } | null)?.field;
          this.fieldMessages.set(typeof named === 'string' && err.uiMessage ? { [named]: err.uiMessage } : {});
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
