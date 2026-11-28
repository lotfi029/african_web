import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { registerUnsavedWork } from '../../../core/unsaved-work.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { buildBody, type FieldDef, type ValidationResult } from './collection-config';
import { apiLength, fieldErrorsFrom, issueReport } from '../../../core/api-field-errors';
import { MdFieldComponent } from './md-field.component';
import { AssetLookupService } from './asset-lookup.service';
import { AssetPickerComponent } from './asset-picker.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { stableStringify } from '../../../core/dirty-check';

/**
 * The generic add/edit form every B4 screen's config drives (plan B3),
 * rendered as a dialog (plan P6, divergence D1 — the prototype's `.edbox`
 * was an inline panel, screenshot 13 is a full-page form; a dialog is
 * cheaper and better here given `DialogComponent`'s existing focus trap
 * and scroll lock). `draft`/`isNew` are supplied by the parent screen — a
 * freshly-built default object for "add", the fetched row for "edit", or
 * `null` when nothing is being edited — so this component never has to
 * know a single thing about any particular collection's create-mode
 * defaults (kind presets, computed sortOrder, etc.), only how to render
 * and submit whatever `fields` it's given.
 *
 * **Always rendered by the parent screen**, never behind an `@if
 * (editing(); as draft)` — `draftInput() === null` closes the dialog via
 * `<app-dialog>`'s own `open` input rather than destroying this
 * component. That distinction matters: `DialogComponent`'s focus-trap/
 * inert/scroll-lock cleanup runs from an `effect()` that reacts to `open`
 * going false, not from a destroy hook — an `@if` that unmounts the
 * dialog *while still open* would skip that cleanup and leave the page
 * permanently scroll-locked with stale `inert` attributes on every
 * sibling. Every one of B4's ~13 screens must follow this contract.
 */
@Component({
  selector: 'app-inline-editor',
  imports: [FormsModule, AssetPickerComponent, ImgComponent, DialogComponent, MdFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Doc 50: the field counter. Component-scoped, not admin.css (budget).
  styles: `
    .count {
      display: block;
      text-align: end;
      font-family: var(--fm);
      font-size: 0.75rem;
      color: var(--muted);
    }
    .fgrp {
      grid-column: 1 / -1;
      margin: 8px 0 0;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line);
      font-size: 0.95rem;
      color: var(--heading);
    }
    .fgrp:first-child {
      margin-top: 0;
    }
    .count.over {
      color: var(--danger-fg);
      font-weight: 600;
    }
  `,
  template: `
    <app-dialog [open]="draftInput() !== null" [wide]="true" [heading]="isNew() ? dict().admin.newT : dict().admin.editT" (close)="requestClose()">
      <form class="edgrid" (ngSubmit)="submit()">
        @for (field of fields(); track field.name; let i = $index) {
          @if (field.group && field.group !== fields()[i - 1]?.group) {
            <h3 class="fgrp full">{{ field.group }}</h3>
          }
          <div class="field" [class.full]="field.full" [hidden]="field.kind === 'hidden'">
            @switch (field.kind) {
              @case ('textarea') {
                <label [for]="'f_' + field.name">{{ field.label }}{{ field.required ? ' *' : '' }}</label>
                <textarea [id]="'f_' + field.name" [attr.dir]="field.dir ?? null" [attr.maxlength]="field.enforceMax ? field.maxLength : null" [attr.aria-describedby]="field.maxLength ? 'c_' + field.name : null" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name"></textarea>
              }
              @case ('markdown') {
                <app-md-field
                  [fieldId]="'f_' + field.name"
                  [name]="field.name"
                  [label]="field.label"
                  [value]="$any(draft()[field.name])"
                  [countLabel]="dict().libPage.count"
                  (valueChange)="set(field.name, $event)"
                />
              }
              @case ('select') {
                <label [for]="'f_' + field.name">{{ field.label }}{{ field.required ? ' *' : '' }}</label>
                <select [id]="'f_' + field.name" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name">
                  @for (opt of field.options; track opt.value) {
                    <option [value]="opt.value">{{ opt.label }}</option>
                  }
                </select>
              }
              @case ('checkbox') {
                <label class="chk">
                  <input type="checkbox" [ngModel]="draft()[field.name]" (ngModelChange)="set(field.name, $event)" [name]="field.name" />
                  {{ field.label }}
                </label>
              }
              @case ('readonly') {
                <label>{{ field.label }}</label>
                <input type="text" [value]="draft()[field.name]" disabled dir="ltr" />
              }
              @case ('asset') {
                <label>{{ field.label }}</label>
                <div class="row g12 center">
                  <div class="thumb-box">
                    @if (assetFor(field.name); as asset) {
                      @if (asset.kind === 'image') {
                        <app-img [publicId]="asset.publicId" [alt]="asset.altAr" />
                      } @else {
                        <div class="file-badge">PDF</div>
                      }
                    }
                  </div>
                  <div class="row g6 wrap">
                    <button type="button" class="btn btn-quiet xs" (click)="openPicker(field.name)">{{ draft()[field.name] ? dict().admin.replace : dict().admin.pick }}</button>
                    @if (draft()[field.name]) {
                      <button type="button" class="btn btn-danger xs" (click)="set(field.name, null)">{{ dict().admin.remove }}</button>
                    }
                  </div>
                </div>
              }
              @case ('hidden') {}
              @default {
                <label [for]="'f_' + field.name">{{ field.label }}{{ field.required ? ' *' : '' }}</label>
                <input
                  [id]="'f_' + field.name"
                  [type]="field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : 'text'"
                  [attr.dir]="field.dir ?? null"
                  [placeholder]="field.placeholder ?? ''"
                  [attr.maxlength]="field.kind === 'text' && field.maxLength && !field.maxAdvisory ? field.maxLength : null"
                  [attr.aria-describedby]="field.maxLength ? 'c_' + field.name : null"
                  [ngModel]="draft()[field.name]"
                  (ngModelChange)="set(field.name, $event)"
                  [name]="field.name"
                />
              }
            }
            @if (field.maxLength && field.kind !== 'markdown') {
              <!-- Doc 50 §2.6/§3.4: a live counter; over the limit it turns red. (A markdown field shows its own.) -->
              <span class="count" [id]="'c_' + field.name" [class.over]="lengthOf(field.name) > field.maxLength">{{ lengthOf(field.name) }} / {{ field.maxLength }}</span>
            }
            @if (field.hint) {
              <span class="hint">{{ field.hint }}</span>
            }
            @if (fieldMessages()[field.name]; as own) {
              <!-- AFRICA-FIX H6: a message for this field alone (over its limit, here or at the API). -->
              <span class="field-error" role="alert">{{ own }}</span>
            } @else if (fieldErrors().has(field.name) && errorMessage()) {
              <!-- An API (or validate) error that names this field, shown under it. -->
              <span class="field-error" role="alert">{{ errorMessage() }}</span>
            }
          </div>
        }
        <!-- docs/42 §5.5: an optional slot for screen-specific UI inside the
             dialog, after the fields (the Beneficiaries attachments panel).
             Every other screen projects nothing, so nothing renders. -->
        <ng-content select="[adm-editor-extra]" />
        @if (errorMessage(); as msg) {
          @if (!errorOnField()) {
            <p class="field-error full">{{ msg }}</p>
          }
        }
        @for (note of formNotes(); track note) {
          <!-- AFRICA-FIX H6: API issues no field on this form owns (unknown keys, a field not shown here). -->
          <p class="field-error full" role="alert">{{ note }}</p>
        }
        <div class="full ed-foot">
          @if (previewLabel(); as label) {
            <button class="btn btn-quiet sm ed-foot-preview" type="button" (click)="previewClick.emit()">{{ label }}</button>
          }
          <button class="btn btn-primary sm" type="submit" [disabled]="submitting()">{{ dict().admin.save }}</button>
          <button class="btn btn-ghost sm" type="button" (click)="requestClose()">{{ dict().admin.cancel }}</button>
        </div>
      </form>
      <!-- Inside the editor's own <app-dialog>, not a sibling of it (plan
           P6 nested-dialog fix, found live): DialogComponent's
           makeSiblingsInert() marks every *sibling* of an opening dialog
           inert, at every ancestor level, so that only the dialog itself
           stays interactive. When the picker was a sibling of this
           dialog, opening the editor marked app-asset-picker itself
           inert — and inert is inherited by all descendants with no way
           to opt back out, so the picker's own dialog rendered but
           couldn't be clicked into at all once nested inside an open
           editor. Nesting it in the projected content instead means the
           editor's own sibling-walk never reaches it. -->
      <app-asset-picker [open]="pickingField() !== null" [kindFilter]="pickingKindFilter()" (close)="pickingField.set(null)" (picked)="onPicked($event)" />
      <!-- B3: nested the same way as app-asset-picker above, and for the
           same reason (its own comment just above) -- a sibling of this
           dialog would be marked inert the moment ITS dialog opens, since
           DialogComponent's makeSiblingsInert() walk has no way to know a
           sibling element is itself a dialog about to open. -->
      <app-dialog [open]="confirmDiscardOpen()" [heading]="dict().admin.discardT" (close)="confirmDiscardOpen.set(false)">
        <div class="row mt-10">
          <button type="button" class="btn btn-danger sm" (click)="discardConfirmed()">{{ dict().admin.discard }}</button>
          <button type="button" class="btn btn-ghost sm" (click)="confirmDiscardOpen.set(false)">{{ dict().admin.keepEditing }}</button>
        </div>
      </app-dialog>
    </app-dialog>
  `,
})
export class InlineEditorComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetLookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;

  readonly collection = input.required<string>();
  readonly fields = input.required<FieldDef[]>();
  /** `null` when nothing is being edited — the dialog is then closed
   * (`draftInput() !== null` above), not this component unmounted. See
   * the class doc comment. */
  readonly draftInput = input.required<Record<string, unknown> | null>();
  readonly isNew = input.required<boolean>();
  /** Returns an error message (already localized) if the draft fails a
   * collection-specific rule the generic allow-list can't express (e.g. a
   * required select, or "at least one of X/Y"); null means valid. */
  readonly validate = input<(d: Record<string, unknown>) => ValidationResult>();
  /** Post-processes the allow-listed body before it's sent — e.g.
   * extracting a bare YouTube id from a pasted URL. Identity if omitted. */
  readonly transform = input<(d: Record<string, unknown>) => Record<string, unknown>>();
  /** An optional extra footer action (plan P6) — e.g. `meetings.component.ts`'s
   * "preview" link, which mints a real signed-preview token for the row
   * being edited. `null`/omitted renders nothing; the three screens that
   * had this button before the dialog conversion (meetings, news,
   * library) decide per-render whether to show it (typically `!isNew()`,
   * since there is nothing to preview before the first save). */
  readonly previewLabel = input<string | null>(null);

  /** Emits the API's response — the saved row, with its id (and, for a
   * Beneficiaries post, its slug) — so a screen can keep a brand-new row open
   * after its first save (docs/42 §5.5). Screens that only reload ignore it. */
  readonly saved = output<Record<string, unknown>>();
  readonly cancelled = output<void>();
  readonly previewClick = output<void>();
  /** Every edit, for a screen that previews the draft live (doc 50 §2.6's news card). */
  readonly draftChange = output<Record<string, unknown>>();

  readonly draft = signal<Record<string, unknown>>({});
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  /** Fields the last error named — the API's `field` / `issues[].path`, or a field-pinned `validate` result. */
  readonly fieldErrors = signal<ReadonlySet<string>>(new Set());
  /** AFRICA-FIX H6: per-field messages (length limits), shown instead of the generic line. */
  readonly fieldMessages = signal<Record<string, string>>({});
  /** AFRICA-FIX H6: API issues for the foot of the form. */
  readonly formNotes = signal<string[]>([]);
  /** True when the error already shows under one of this form's fields — then not repeated at the foot. */
  readonly errorOnField = computed(() => this.fields().some((f) => this.fieldErrors().has(f.name)));

  // B3: `null` means "nothing open to compare against" (also true right
  // after a discard or a successful save) -- `dirty()` is deliberately
  // false in that state rather than comparing against an empty object,
  // which would make a freshly-opened "add" form with default values
  // (isNew()'s draft already has sortOrder/kind presets, etc. -- see the
  // class doc comment) look dirty before anyone has typed anything.
  private readonly snapshot = signal<string | null>(null);
  /** The record as last handed in, to tell the editor's own changes apart on a same-record refresh. */
  private base: Record<string, unknown> | null = null;
  readonly dirty = computed(() => {
    const snap = this.snapshot();
    return snap !== null && stableStringify(this.draft()) !== snap;
  });
  readonly confirmDiscardOpen = signal(false);

  /** Name of the `kind:'asset'` field the picker dialog is currently open
   * for, or null when closed — one shared picker instance serves every
   * asset field on the form rather than one dialog per field. */
  readonly pickingField = signal<string | null>(null);
  readonly pickingKindFilter = computed(() => this.fields().find((f) => f.name === this.pickingField())?.assetKind);

  constructor() {
    // Review W2: a 401/403 on save re-prompts in place instead of navigating away from this draft.
    registerUnsavedWork(() => this.dirty());
    // Only resets `draft` on a real (non-null) input — leaving the last
    // draft in place while `draftInput()` is null (dialog closing/closed)
    // avoids the form visibly clearing itself mid-close-transition, since
    // `.modal`'s fade is still running when Angular tears nothing down
    // (this component stays mounted; only `<app-dialog>`'s `open` flips).
    effect(() => {
      const d = this.draftInput();
      if (!d) {
        this.base = null;
        return;
      }
      // The same record handed in again while the form is open (a screen
      // refreshing it, e.g. the library's «refresh cover»): keep what the
      // editor already typed and take only the fields they didn't touch
      // from the fresh copy. Replacing the draft wholesale wiped their
      // unsaved input.
      const base = this.base;
      if (base && d['id'] !== undefined && base['id'] === d['id']) {
        const current = untracked(this.draft);
        const edited = Object.keys(current).filter((k) => stableStringify(current[k]) !== stableStringify(base[k]));
        const merged: Record<string, unknown> = { ...d };
        for (const k of edited) merged[k] = current[k];
        this.base = { ...d };
        this.draft.set(merged);
        this.draftChange.emit({ ...merged });
        this.snapshot.set(stableStringify(d));
        return;
      }
      this.base = { ...d };
      this.draft.set({ ...d });
      this.errorMessage.set(null);
      this.fieldErrors.set(new Set());
      this.fieldMessages.set({});
      this.formNotes.set([]);
      this.draftChange.emit({ ...d });
      this.snapshot.set(stableStringify(d));
    });
    this.assetLookup.ensureLoaded();
  }

  // B3 (docs/39 P1 item 7): every way to close the editor -- the dialog's
  // ×, its backdrop, Escape (all three surface through `<app-dialog>`'s
  // one `close` output) and the إلغاء button -- used to discard silently.
  // Routed through here instead of `cancelled.emit()` directly.
  requestClose(): void {
    if (this.dirty()) {
      this.confirmDiscardOpen.set(true);
      return;
    }
    this.cancelled.emit();
  }

  discardConfirmed(): void {
    this.confirmDiscardOpen.set(false);
    this.snapshot.set(null);
    this.cancelled.emit();
  }

  // Client-side navigation (Angular Router — the in-app "back to the
  // list" a visitor takes far more often than an actual tab close) never
  // fires `beforeunload`; only a real page unload does (a reload, closing
  // the tab, or typing a new URL). A route-level guard would be needed for
  // the former and isn't part of this pass — left as a known gap, not
  // silently assumed to be covered by this.
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.dirty()) return;
    event.preventDefault();
    // Legacy requirement some browsers still check for the confirmation
    // prompt to appear at all; the string itself is never shown (every
    // modern browser substitutes its own generic message).
    event.returnValue = '';
  }

  set(name: string, value: unknown): void {
    this.draft.update((d) => ({ ...d, [name]: value }));
    this.draftChange.emit(this.draft());
  }

  /** AFRICA-FIX H6: the length the API's `.max()` checks — trimmed, UTF-16 units — so the counter and the server agree. */
  lengthOf(name: string): number {
    return apiLength(this.draft()[name]);
  }

  private fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
  }

  assetFor(fieldName: string) {
    return this.assetLookup.byId(this.draft()[fieldName] as string | null | undefined);
  }

  openPicker(fieldName: string): void {
    this.pickingField.set(fieldName);
  }

  onPicked(assetId: string | null): void {
    const field = this.pickingField();
    if (field) this.set(field, assetId);
    this.pickingField.set(null);
  }


  submit(): void {
    if (this.submitting() || this.draftInput() === null) return;
    this.errorMessage.set(null);
    this.fieldErrors.set(new Set());
    this.fieldMessages.set({});
    this.formNotes.set([]);

    for (const field of this.fields()) {
      if (field.required && !String(this.draft()[field.name] ?? '').trim()) {
        this.errorMessage.set(`${field.label} — ${this.requiredHint()}`);
        return;
      }
    }
    // AFRICA-FIX H6: a value over its limit never reaches the API.
    const tooLong: Record<string, string> = {};
    for (const field of this.fields()) {
      const n = this.lengthOf(field.name);
      if (field.maxLength && !field.maxAdvisory && n > field.maxLength) tooLong[field.name] = this.fill(this.dict().admin.tooLong, { max: field.maxLength, n });
    }
    if (Object.keys(tooLong).length) {
      this.fieldMessages.set(tooLong);
      this.fieldErrors.set(new Set(Object.keys(tooLong)));
      this.errorMessage.set(this.dict().admin.invalidField);
      return;
    }
    const customError = this.validate()?.(this.draft());
    if (customError) {
      if (typeof customError === 'string') {
        this.errorMessage.set(customError);
      } else {
        this.errorMessage.set(customError.message);
        this.fieldErrors.set(new Set([customError.field]));
      }
      return;
    }

    let body = buildBody(this.draft(), this.fields(), { partial: !this.isNew() && !!this.draft()['id'] });
    const transform = this.transform();
    if (transform) body = transform(body);

    this.submitting.set(true);
    const collection = this.collection();
    const id = this.draft()['id'] as string | undefined;
    const req = this.isNew() || !id ? this.api.create<Record<string, unknown>>(collection, body) : this.api.update<Record<string, unknown>>(collection, id, body);
    req.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (row) => {
        this.submitting.set(false);
        this.snapshot.set(null); // B3: saved, so nothing left to guard against discarding
        this.toast.show(this.dict().admin.saved);
        this.saved.emit(row ?? {});
      },
      error: (err: ApiError) => {
        this.submitting.set(false);
        const msg = err.uiMessage ?? messageFor(err.code, this.localeSvc.locale());
        this.errorMessage.set(msg);
        this.fieldErrors.set(fieldErrorsFrom(err.error));
        const a = this.dict().admin;
        const report = issueReport(err.error, new Set(this.fields().map((f) => f.name)), {
          tooLong: (max) => this.fill(a.tooLongServer, { max }),
          unknownKeys: (keys) => this.fill(a.unknownKeys, { keys: keys.join('، ') }),
          invalidNamed: (name) => this.fill(a.invalidNamed, { name }),
        });
        this.fieldMessages.set(report.fields);
        this.formNotes.set(report.form);
        this.toast.show(msg, true);
      },
    });
  }

  private requiredHint(): string {
    return this.dict().admin.req;
  }
}
