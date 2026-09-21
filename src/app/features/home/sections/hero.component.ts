import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { LocaleService } from '../../../core/locale.service';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import type { HomeGovernanceSummary, SiteSettings } from '../../../core/api-types.public';
import { safeEmbedUrl } from '../../../core/embed-url';

@Component({
  selector: 'app-home-hero',
  imports: [RouterLink, DialogComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero">
      <div class="wrap">
        <div>
          <span class="tag hin"><i></i>{{ dict().home.tag }}</span>
          <h1 class="hin hin-2">{{ settings().heroTitle }}</h1>
          <p class="lede hin hin-3">{{ settings().tagline }}</p>
          <div class="cta hin hin-4">
            <a class="btn btn-primary" [routerLink]="['/', locale(), 'library', 'audios']">{{ settings().ctaLabel || dict().nav.library }} <span class="arr">→</span></a>
            @if (settings().introEmbedUrl) {
              <button class="btn btn-ghost" type="button" (click)="videoOpen.set(true)">{{ dict().watch }}</button>
            }
          </div>
          <div class="facts hin hin-5">
            @for (f of facts(); track f.label) {
              <span><b>{{ f.value }}</b> {{ f.label }}</span>
            }
          </div>
        </div>
        <div class="vid hin hin-3">
          @if (settings().introEmbedUrl) {
            <button class="frame" type="button" (click)="videoOpen.set(true)" [attr.aria-label]="settings().videoTitle">
              <span class="play"><span><app-icon name="play" /></span></span>
            </button>
          } @else {
            <div class="frame frame-empty">
              <span class="play"><span><app-icon name="play" /></span></span>
            </div>
          }
          <div class="cap">
            <b>{{ settings().videoTitle }}</b>
          </div>
        </div>
      </div>
    </section>

    @if (settings().introEmbedUrl) {
      <app-dialog [open]="videoOpen()" [heading]="settings().videoTitle ?? ''" [wide]="true" (close)="videoOpen.set(false)">
        @if (videoOpen()) {
          <div class="video-frame">
            <iframe [src]="safeIntroUrl()" allow="autoplay; encrypted-media" allowfullscreen></iframe>
          </div>
        }
      </app-dialog>
    }
  `,
})
export class HeroComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly settings = input.required<SiteSettings>();
  readonly languageCount = input.required<number>();
  readonly libraryTotal = input.required<number>();
  // /home now carries an exact governance.documents.total (plan C1) — this
  // used to be four separate `/governance/documents/:slug` requests
  // (forkJoin'd in parallel), each a self-proxied SSR round trip, summing
  // `documents.length` off a `limit=50` page and under-reporting past 50
  // documents in a category. Same `input.required` pattern as the two
  // props above; home.component.ts passes `p.governance` alongside them.
  readonly governance = input.required<HomeGovernanceSummary>();

  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly videoOpen = signal(false);

  readonly facts = computed(() => {
    const dict = this.dict();
    const values = [this.governance().documents.total, this.languageCount(), this.libraryTotal()];
    // L8: `dict.home.facts` and `values` are meant to stay in lockstep —
    // if the dictionary ever grows a fourth fact with no matching value,
    // `values[i]` would be `undefined` and render as the literal text
    // "undefined" rather than a number. Falling back to 0 is honest for a
    // count-like fact; it's also a signal something needs wiring, not a
    // silent mismatch.
    return dict.home.facts.map((pair, i) => ({
      value: values[i] ?? 0,
      label: pair.join(' '),
    }));
  });

  // Bound only from `settings().introEmbedUrl`, which the API already
  // resolves server-side to one of three CSP-allowed origins (D-12) — never
  // built from `introSourceUrl`. safeEmbedUrl() (plan L10) is belt-and-
  // braces over that server-side guarantee and the real enforcement layer,
  // `frame-src` itself.
  readonly safeIntroUrl = computed(() => {
    const url = safeEmbedUrl(this.settings().introEmbedUrl);
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
}
