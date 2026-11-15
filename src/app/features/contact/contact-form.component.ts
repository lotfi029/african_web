import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import type { ApiError } from '../../core/interceptors/error.interceptor';
import type { ContactMessageType, ContactRequest } from '../../core/api-types.public';

/** Digits (Latin or Arabic-Indic), spaces and a leading +; the API cleans it further. */
export const PHONE_PATTERN = /^\+?[\d٠-٩۰-۹][\d٠-٩۰-۹ ]{6,18}$/;
const MESSAGE_MAX = 5000;

type Field = 'fullName' | 'email' | 'phone' | 'message';

/**
 * The one contact form (POST /contact), shared by the contact page and the
 * home page's «تواصل معنا» section. `idPrefix` keeps the field ids unique
 * per instance (the contact page uses `ct`, the home page `hct`).
 */
@Component({
  selector: 'app-contact-form',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './contact-form.component.css',
  template: `
    @if (status() === 'sent') {
      <div class="ct-done">
        <h2 #doneHeading tabindex="-1">{{ c().sentT }}</h2>
        <p>{{ c().sentP }}</p>
      </div>
    } @else {
      <form class="form" novalidate (ngSubmit)="submit(f)" (input)="bump()" #f="ngForm">
        <p class="ct-req"><span aria-hidden="true">*</span> {{ c().required }}</p>
        @if (showSummary() && errors().length) {
          <div class="ct-errs" aria-live="polite">
            <p>{{ c().errorsT }}</p>
            <ul>
              @for (e of errors(); track e.field) {
                <li><a [href]="'#' + pre() + '-' + e.field" (click)="focusField($event, e.field)">{{ e.label }}: {{ e.message }}</a></li>
              }
            </ul>
          </div>
        }
        <div class="row2">
          <div class="field">
            <label [attr.for]="pre() + '-fullName'\">{{ dict().contactF.name }} <span aria-hidden="true">*</span></label>
            <input
              [id]="pre() + '-fullName'\"
              name="fullName"
              autocomplete="name"
              required
              maxlength="191"
              [(ngModel)]="fullName"
              (blur)="touch('fullName')"
              [attr.aria-invalid]="shown('fullName') ? 'true' : null"
              [attr.aria-describedby]="shown('fullName') ? pre() + '-fullName-err' : null"
            />
            @if (shown('fullName'); as msg) {
              <span class="field-error" [id]="pre() + '-fullName-err'\">{{ msg }}</span>
            }
          </div>
          <div class="field">
            <label [attr.for]="pre() + '-email'\">{{ dict().contactF.email }} <span aria-hidden="true">*</span></label>
            <input
              [id]="pre() + '-email'\"
              name="email"
              type="email"
              dir="ltr"
              autocomplete="email"
              required
              maxlength="191"
              [(ngModel)]="email"
              (blur)="touch('email')"
              [attr.aria-invalid]="shown('email') ? 'true' : null"
              [attr.aria-describedby]="shown('email') ? pre() + '-email-err' : null"
            />
            @if (shown('email'); as msg) {
              <span class="field-error" [id]="pre() + '-email-err'\">{{ msg }}</span>
            }
          </div>
        </div>
        <div class="row2">
          <div class="field">
            <label [attr.for]="pre() + '-phone'\">{{ c().phone }}</label>
            <input
              [id]="pre() + '-phone'\"
              name="phone"
              type="tel"
              inputmode="tel"
              dir="ltr"
              autocomplete="tel"
              maxlength="40"
              [placeholder]="'05X XXX XXXX'"
              [(ngModel)]="phone"
              (blur)="touch('phone')"
              [attr.aria-invalid]="shown('phone') ? 'true' : null"
              [attr.aria-describedby]="pre() + '-phone-hint' + (shown('phone') ? ' ' + pre() + '-phone-err' : '')"
            />
            <span class="hint" [id]="pre() + '-phone-hint'\">{{ c().phoneHint }}</span>
            @if (shown('phone'); as msg) {
              <span class="field-error" [id]="pre() + '-phone-err'\">{{ msg }}</span>
            }
          </div>
          <div class="field">
            <label [attr.for]="pre() + '-type'\">{{ c().type }}</label>
            <select [id]="pre() + '-type'\" name="messageType" [(ngModel)]="messageType">
              @for (t of types; track t) {
                <option [value]="t">{{ c().types[t] }}</option>
              }
            </select>
          </div>
        </div>
        <div class="field">
          <label [attr.for]="pre() + '-message'\">{{ dict().contactF.msg }} <span aria-hidden="true">*</span></label>
          <textarea
            [id]="pre() + '-message'\"
            name="message"
            rows="6"
            required
            [attr.maxlength]="messageMax"
            [(ngModel)]="message"
            (blur)="touch('message')"
            [attr.aria-invalid]="shown('message') ? 'true' : null"
            [attr.aria-describedby]="shown('message') ? pre() + '-message-err' : null"
          ></textarea>
          @if (shown('message'); as msg) {
            <span class="field-error" [id]="pre() + '-message-err'\">{{ msg }}</span>
          }
        </div>
        <!-- Anti-spam, as on the home form before: a honeypot a person
             never sees, and the time the form was shown. -->
        <div class="hp" aria-hidden="true">
          <label [attr.for]="pre() + '-website'\">Website</label>
          <input [id]="pre() + '-website'\" name="website" tabindex="-1" autocomplete="off" [(ngModel)]="website" />
        </div>
        @if (serverError(); as err) {
          <p class="ct-alert" role="alert">{{ err }}</p>
        }
        <div>
          <button class="btn btn-primary" type="submit" [disabled]="status() === 'sending'" [attr.aria-busy]="status() === 'sending'">
            {{ status() === 'sending' ? c().sending : c().send }}
          </button>
          <span class="sr" role="status">{{ status() === 'sending' ? c().sending : '' }}</span>
        </div>
      </form>
    }
  `,
})
export class ContactFormComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly doneHeading = viewChild<ElementRef<HTMLElement>>('doneHeading');

  /** Prefix for the field ids: `ct` → `ct-fullName`, `ct-email`, … */
  readonly idPrefix = input('ct');
  readonly pre = this.idPrefix;

  readonly dict = this.localeSvc.dict;
  readonly c = computed(() => this.dict().contactPage);
  readonly types: ContactMessageType[] = ['enquiry', 'complaint', 'suggestion'];
  readonly messageMax = MESSAGE_MAX;

  fullName = '';
  email = '';
  phone = '';
  messageType: ContactMessageType = 'enquiry';
  message = '';
  website = '';
  private readonly formRenderedAt = Date.now();

  readonly status = signal<'idle' | 'sending' | 'sent'>('idle');
  readonly serverError = signal<string | null>(null);
  private readonly touched = signal<ReadonlySet<Field>>(new Set());
  readonly showSummary = signal(false);
  /** The fields are plain ngModel properties; bumped on input so `errors()` recomputes. */
  private readonly revision = signal(0);

  bump(): void {
    this.revision.update((n) => n + 1);
  }

  readonly errors = computed(() => {
    this.revision();
    const c = this.c();
    const d = this.dict().contactF;
    const out: { field: Field; label: string; message: string }[] = [];
    if (!this.fullName.trim()) out.push({ field: 'fullName', label: d.name, message: c.errReq });
    if (!this.email.trim()) out.push({ field: 'email', label: d.email, message: c.errReq });
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) out.push({ field: 'email', label: d.email, message: d.emailInvalid });
    if (this.phone.trim() && !PHONE_PATTERN.test(this.phone.trim())) out.push({ field: 'phone', label: c.phone, message: c.errPhone });
    if (!this.message.trim()) out.push({ field: 'message', label: d.msg, message: c.errReq });
    else if (this.message.length > MESSAGE_MAX) out.push({ field: 'message', label: d.msg, message: c.errTooLong });
    return out;
  });

  constructor() {
    // Success replaces the form; move focus to its heading so a screen
    // reader announces it and keyboard users aren't left on a removed button.
    effect(() => {
      const heading = this.doneHeading();
      if (heading) heading.nativeElement.focus();
    });
  }

  /** The field's message, once it has been left or a submit was tried. */
  shown(field: Field): string | null {
    if (!this.touched().has(field) && !this.showSummary()) return null;
    return this.errors().find((e) => e.field === field)?.message ?? null;
  }

  touch(field: Field): void {
    this.revision.update((n) => n + 1);
    this.touched.update((t) => new Set(t).add(field));
  }

  focusField(event: Event, field: Field): void {
    event.preventDefault();
    document.getElementById(`${this.pre()}-${field}`)?.focus();
  }

  submit(form: NgForm): void {
    this.revision.update((n) => n + 1);
    this.serverError.set(null);
    if (this.errors().length) {
      this.showSummary.set(true);
      document.getElementById(`${this.pre()}-${this.errors()[0].field}`)?.focus();
      return;
    }
    this.status.set('sending');
    const body: ContactRequest = {
      fullName: this.fullName.trim(),
      email: this.email.trim(),
      phone: this.phone.trim() || null,
      messageType: this.messageType,
      message: this.message,
      website: this.website,
      formRenderedAt: this.formRenderedAt,
    };
    // Any 2xx is success, even when the honeypot/timing trap silently
    // rejected it server-side (plan correction 9).
    this.api
      .post('/contact', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.status.set('sent');
          form.resetForm();
        },
        error: (err: ApiError) => {
          this.status.set('idle');
          this.serverError.set(err.status === 429 ? this.c().rateLimited : (err.uiMessage ?? this.c().failed));
        },
      });
  }
}
