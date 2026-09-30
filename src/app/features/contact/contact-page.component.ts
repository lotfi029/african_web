import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { buildMapEmbed } from '../../core/map-embed';
import type { ApiError } from '../../core/interceptors/error.interceptor';
import type { Channel, ChannelType, ContactMessageType, ContactRequest, HomePayload } from '../../core/api-types.public';
import { IconComponent, type IconName } from '../../shared/ui/icon/icon.component';
import { SocialLinksComponent } from '../../shared/ui/social-links/social-links.component';

/** Digits (Latin or Arabic-Indic), spaces and a leading +; the API cleans it further. */
export const PHONE_PATTERN = /^\+?[\d٠-٩۰-۹][\d٠-٩۰-۹ ]{6,18}$/;
const MESSAGE_MAX = 5000;

const CHANNEL_ICONS: Partial<Record<ChannelType, IconName>> = { phone: 'msg', whatsapp: 'msg', email: 'mail', address: 'home', hours: 'cal' };

/** Where a phone/WhatsApp/email channel links when the row has no URL of its own. */
export function channelHref(c: Channel): string | null {
  if (c.url) return c.url;
  const v = (c.value ?? '').trim();
  if (!v) return null;
  const digits = v.replace(/[^\d+]/g, '');
  if (c.type === 'phone') return `tel:${digits}`;
  if (c.type === 'whatsapp') return `https://wa.me/${digits.replace(/^\+/, '').replace(/^0/, '966')}`;
  if (c.type === 'email') return `mailto:${v}`;
  return null;
}

type Field = 'fullName' | 'email' | 'phone' | 'message';

/**
 * Doc 46 F2: `/:lang/contact` — ta3lom.sa's contact page (form on the start
 * side, a tinted aside with the channels, licence number, social accounts
 * and map on the end side), in darafrica's pieces. The home page keeps only
 * the channels and a link here, so this is the one contact form.
 */
@Component({
  selector: 'app-contact-page',
  imports: [FormsModule, RouterLink, IconComponent, SocialLinksComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './contact-page.component.css',
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().nav.contact }}</span>
        </nav>
        <h1>{{ dict().nav.contact }}</h1>
        <p>{{ c().lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      <div class="ct-split">
        <div class="ct-main">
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
                      <li><a [href]="'#ct-' + e.field" (click)="focusField($event, e.field)">{{ e.label }}: {{ e.message }}</a></li>
                    }
                  </ul>
                </div>
              }
              <div class="row2">
                <div class="field">
                  <label for="ct-fullName">{{ dict().contactF.name }} <span aria-hidden="true">*</span></label>
                  <input
                    id="ct-fullName"
                    name="fullName"
                    autocomplete="name"
                    required
                    maxlength="191"
                    [(ngModel)]="fullName"
                    (blur)="touch('fullName')"
                    [attr.aria-invalid]="shown('fullName') ? 'true' : null"
                    [attr.aria-describedby]="shown('fullName') ? 'ct-fullName-err' : null"
                  />
                  @if (shown('fullName'); as msg) {
                    <span class="field-error" id="ct-fullName-err">{{ msg }}</span>
                  }
                </div>
                <div class="field">
                  <label for="ct-email">{{ dict().contactF.email }} <span aria-hidden="true">*</span></label>
                  <input
                    id="ct-email"
                    name="email"
                    type="email"
                    dir="ltr"
                    autocomplete="email"
                    required
                    maxlength="191"
                    [(ngModel)]="email"
                    (blur)="touch('email')"
                    [attr.aria-invalid]="shown('email') ? 'true' : null"
                    [attr.aria-describedby]="shown('email') ? 'ct-email-err' : null"
                  />
                  @if (shown('email'); as msg) {
                    <span class="field-error" id="ct-email-err">{{ msg }}</span>
                  }
                </div>
              </div>
              <div class="row2">
                <div class="field">
                  <label for="ct-phone">{{ c().phone }}</label>
                  <input
                    id="ct-phone"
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
                    [attr.aria-describedby]="'ct-phone-hint' + (shown('phone') ? ' ct-phone-err' : '')"
                  />
                  <span class="hint" id="ct-phone-hint">{{ c().phoneHint }}</span>
                  @if (shown('phone'); as msg) {
                    <span class="field-error" id="ct-phone-err">{{ msg }}</span>
                  }
                </div>
                <div class="field">
                  <label for="ct-type">{{ c().type }}</label>
                  <select id="ct-type" name="messageType" [(ngModel)]="messageType">
                    @for (t of types; track t) {
                      <option [value]="t">{{ c().types[t] }}</option>
                    }
                  </select>
                </div>
              </div>
              <div class="field">
                <label for="ct-message">{{ dict().contactF.msg }} <span aria-hidden="true">*</span></label>
                <textarea
                  id="ct-message"
                  name="message"
                  rows="6"
                  required
                  [attr.maxlength]="messageMax"
                  [(ngModel)]="message"
                  (blur)="touch('message')"
                  [attr.aria-invalid]="shown('message') ? 'true' : null"
                  [attr.aria-describedby]="shown('message') ? 'ct-message-err' : null"
                ></textarea>
                @if (shown('message'); as msg) {
                  <span class="field-error" id="ct-message-err">{{ msg }}</span>
                }
              </div>
              <!-- Anti-spam, as on the home form before: a honeypot a person
                   never sees, and the time the form was shown. -->
              <div class="hp" aria-hidden="true">
                <label for="ct-website">Website</label>
                <input id="ct-website" name="website" tabindex="-1" autocomplete="off" [(ngModel)]="website" />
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
        </div>

        <aside class="ct-aside" [attr.aria-label]="c().asideT">
          <h2 class="ct-aside-t">{{ c().asideT }}</h2>
          <dl class="ct-dl">
            @for (ch of channels(); track ch.id) {
              <div>
                <dt>
                  @if (icon(ch); as ic) {
                    <app-icon class="ct-ic" [name]="ic" />
                  }
                  {{ ch.label }}
                </dt>
                <dd>
                  @if (href(ch); as h) {
                    <a [href]="h" [attr.dir]="isLatin(ch) ? 'ltr' : null" [attr.target]="ch.type === 'whatsapp' ? '_blank' : null" [attr.rel]="ch.type === 'whatsapp' ? 'noopener' : null">{{ ch.value ?? ch.label }}</a>
                  } @else {
                    <span [attr.dir]="isLatin(ch) ? 'ltr' : null">{{ ch.value }}</span>
                  }
                </dd>
              </div>
            }
            @if (licenceNo(); as lic) {
              <div>
                <dt>{{ dict().govPage.licNo }}</dt>
                <dd>
                  <a class="ct-lic" [routerLink]="['/', locale(), 'governance', 'licensing']" [attr.aria-label]="dict().govPage.licNo + ' ' + lic + ' — ' + c().licNoTo">
                    <bdi dir="ltr">{{ lic }}</bdi>
                  </a>
                </dd>
              </div>
            }
          </dl>
          <app-social-links [channels]="allChannels()" [round]="true" />
          <div class="ct-map">
            @if (mapUrl(); as url) {
              <iframe [src]="url" [title]="mapTitle()" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
            } @else {
              <div class="ct-map-ph"><span>{{ c().mapT }}</span></div>
            }
          </div>
          @if (directions(); as d) {
            <a class="ct-dir" [href]="d" target="_blank" rel="noopener">{{ c().directions }}<span class="sr"> {{ dict().lic.newWindow }}</span></a>
          }
        </aside>
      </div>
    </div>
  `,
})
export class ContactPageComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly doneHeading = viewChild<ElementRef<HTMLElement>>('doneHeading');

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly c = computed(() => this.dict().contactPage);
  readonly types: ContactMessageType[] = ['enquiry', 'complaint', 'suggestion'];
  readonly messageMax = MESSAGE_MAX;

  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly allChannels = computed(() => this.home()?.channels ?? []);
  /** Every non-social channel, in the API's sort order. */
  readonly channels = computed(() => [...this.allChannels()].filter((ch) => ch.type !== 'social').sort((a, b) => a.sortOrder - b.sortOrder));
  readonly licenceNo = computed(() => this.home()?.settings.licenceNo ?? null);
  private readonly location = computed(() => this.home()?.settings.location ?? null);
  private readonly links = computed(() => buildMapEmbed(this.location()));
  // Safe to trust: built from numbers only, on one of the two map origins.
  readonly mapUrl = computed<SafeResourceUrl | null>(() => {
    const l = this.links();
    return l ? this.sanitizer.bypassSecurityTrustResourceUrl(l.embedUrl) : null;
  });
  readonly directions = computed(() => this.links()?.directionsUrl ?? null);
  readonly mapTitle = computed(() => this.location()?.label ?? this.c().mapT);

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
    effect(() => {
      const l = this.locale();
      untracked(() => this.seo.set({ title: `${this.dict().nav.contact} — ${this.dict().short}`, description: this.c().lede, path: '/contact', locale: l }));
    });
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
    document.getElementById(`ct-${field}`)?.focus();
  }

  icon(ch: Channel): IconName | null {
    return CHANNEL_ICONS[ch.type] ?? null;
  }

  href(ch: Channel): string | null {
    return ch.type === 'address' || ch.type === 'hours' ? null : channelHref(ch);
  }

  isLatin(ch: Channel): boolean {
    return ch.type === 'phone' || ch.type === 'whatsapp' || ch.type === 'email';
  }

  submit(form: NgForm): void {
    this.revision.update((n) => n + 1);
    this.serverError.set(null);
    if (this.errors().length) {
      this.showSummary.set(true);
      document.getElementById(`ct-${this.errors()[0].field}`)?.focus();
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
