import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ApiService } from '../../../core/api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { Channel, ContactRequest } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-contact',
  imports: [FormsModule, RevealOnScrollDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top" id="contact">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().nav.contact }}</span>
            <h2 class="h2">{{ dict().home.contactT }}</h2>
            <p class="lede">{{ dict().home.contactL }}</p>
          </div>
        </div>
        <div class="contact">
          @if (status() === 'sent') {
            <div class="empty rv"><b>{{ dict().contactF.sent }}</b></div>
          } @else {
            <form class="form rv" appRevealOnScroll (ngSubmit)="submit(f)" #f="ngForm">
              <div class="row2">
                <div class="field">
                  <label for="cn">{{ dict().contactF.name }}</label>
                  <input id="cn" name="fullName" [(ngModel)]="fullName" required />
                </div>
                <div class="field">
                  <label for="ce">{{ dict().contactF.email }}</label>
                  <input id="ce" name="email" type="email" email dir="ltr" [(ngModel)]="email" required #emailCtrl="ngModel" />
                  @if (emailCtrl.invalid && emailCtrl.touched) {
                    <span class="field-error">{{ dict().contactF.emailInvalid }}</span>
                  }
                </div>
              </div>
              <div class="field">
                <label for="cm">{{ dict().contactF.msg }}</label>
                <textarea id="cm" name="message" [(ngModel)]="message" required></textarea>
              </div>
              <div class="hp" aria-hidden="true">
                <label for="cw">Website</label>
                <input id="cw" name="website" tabindex="-1" autocomplete="off" [(ngModel)]="website" />
              </div>
              @if (status() === 'error') {
                <p class="field-error">{{ errorMessage() }}</p>
                @if (directEmail(); as mail) {
                  <p class="field-error">{{ dict().contactF.directEmail }} <a [href]="'mailto:' + mail" dir="ltr">{{ mail }}</a></p>
                }
              }
              <button class="btn btn-primary justify-start" type="submit" [disabled]="status() === 'sending' || f.invalid">{{ dict().send }}</button>
            </form>
          }
          <aside class="cbox rv" appRevealOnScroll>
            <h3 class="h3-compact">{{ dict().home.followT }}</h3>
            <p class="text-muted-sm">{{ dict().home.followP }}</p>
            <dl class="dl-spaced">
              @for (c of nonSocialChannels(); track c.id) {
                <dt>{{ c.label }}</dt>
                <dd dir="ltr">
                  @if (c.url) {
                    <a [href]="c.url">{{ c.value }}</a>
                  } @else {
                    <span>{{ c.value }}</span>
                  }
                </dd>
              }
            </dl>
          </aside>
        </div>
      </div>
    </section>
  `,
})
export class ContactComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly channels = input.required<Channel[]>();
  readonly dict = this.localeSvc.dict;

  readonly nonSocialChannels = () => this.channels().filter((c) => c.type !== 'social');
  // FR-C-04: on failure, the visitor needs a direct email address as a
  // fallback — the channel data is already here (nonSocialChannels above),
  // it just never surfaced on the error path.
  readonly directEmail = () => this.channels().find((c) => c.type === 'email')?.value ?? null;

  fullName = '';
  email = '';
  message = '';
  website = '';
  private readonly formRenderedAt = Date.now();

  readonly status = signal<'idle' | 'sending' | 'sent' | 'error'>('idle');
  readonly errorMessage = signal('');

  // FR-C-01: previously checked non-emptiness only. NgForm sets
  // `novalidate` on the native element (standard Angular forms
  // behaviour), which suppresses the browser's own type="email" check —
  // so without this, an obviously malformed address sailed straight
  // through. `form.invalid` is the single source of truth the [disabled]
  // binding on the submit button already uses; checked again here because
  // a disabled submit button doesn't stop Enter-to-submit from another
  // field in the same form.
  submit(form: NgForm): void {
    if (form.invalid) return;
    this.status.set('sending');
    const body: ContactRequest = {
      fullName: this.fullName,
      email: this.email,
      message: this.message,
      website: this.website,
      formRenderedAt: this.formRenderedAt,
    };
    // Any 2xx is success, even when the honeypot/timing trap silently
    // rejected it server-side (plan correction 9).
    this.api
      .post('/contact', body)
      // A one-shot POST rather than a re-fetch on route/param change, so
      // there's no supersede race to guard against here (unlike B3's
      // library/governance guards) — just don't let a component destroyed
      // mid-flight (navigating away while the request is still in the air)
      // go on to write to its signals afterwards.
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.status.set('sent');
          this.toast.show(this.dict().contactF.sent);
        },
        error: (err: ApiError) => {
          this.status.set('error');
          this.errorMessage.set(err.uiMessage ?? '');
          this.toast.show(err.uiMessage ?? '', true);
        },
      });
  }
}
