import { ChangeDetectionStrategy, Component, DOCUMENT, OnInit, PLATFORM_ID, computed, inject, input, signal } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { LocaleService } from '../../../core/locale.service';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { ImgComponent, variantSrcset } from '../../../shared/ui/img/img.component';
import { HeroArtComponent } from '../../../shared/ui/hero-art/hero-art.component';
import { ART_MAX_NAMES } from '../../../shared/ui/hero-art/waves';
import { ApiService } from '../../../core/api.service';
import type { HomeGovernanceSummary, Language, SiteSettings } from '../../../core/api-types.public';
import { safeEmbedUrl } from '../../../core/embed-url';

@Component({
  selector: 'app-home-hero',
  imports: [RouterLink, DialogComponent, IconComponent, ImgComponent, HeroArtComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero">
      <app-hero-art [names]="artNames()" />
      <div class="wrap" [class.hero-solo]="!settings().introEmbedUrl">
        <div>
          <span class="tag hin"><i></i>{{ dict().home.tag }}</span>
          <h1 class="hin hin-2">{{ settings().heroTitle }}</h1>
          <p class="lede hin hin-3">{{ settings().tagline }}</p>
          <div class="cta hin hin-4">
            <!-- docs/42 §4: the admin-set link (african.byenah.com/ar or /en,
                 already collapsed per locale by the API), in the same tab as
                 asked. For a new tab add target="_blank" rel="noopener".
                 Unset → the library, as before. -->
            @if (settings().ctaUrl; as url) {
              <a class="btn btn-primary" [href]="url">{{ settings().ctaLabel || dict().nav.library }} <span class="arr">→</span></a>
            } @else {
              <a class="btn btn-primary" [routerLink]="['/', locale(), 'library', 'audios']">{{ settings().ctaLabel || dict().nav.library }} <span class="arr">→</span></a>
            }
            @if (settings().introEmbedUrl) {
              <button class="btn btn-ghost" type="button" (click)="videoOpen.set(true)">{{ dict().watch }}</button>
            }
          </div>
          @if (facts().length) {
            <div class="facts hin hin-5">
              @for (f of facts(); track f.label) {
                <span><b>{{ f.value }}</b> {{ f.label }}</span>
              }
            </div>
          }
        </div>
        @if (settings().introEmbedUrl) {
          <div class="vid hin hin-3">
            <button class="frame" [class.has-cover]="!!settings().introCoverAsset" type="button" (click)="videoOpen.set(true)" [attr.aria-label]="settings().videoTitle">
              <!-- AFRICA-FIX-8: the video's thumbnail under the play button
                   (decorative here: the button's label names the video). -->
              @if (settings().introCoverAsset; as cover) {
                <app-img class="cover" [publicId]="cover.publicId" alt="" [sizes]="coverSizes" [width]="cover.widthPx" [height]="cover.heightPx" [priority]="true" />
              }
              <span class="play"><span><app-icon name="play" /></span></span>
            </button>
            <div class="cap">
              <b>{{ settings().videoTitle }}</b>
            </div>
          </div>
        }
      </div>
    </section>

    @if (settings().introEmbedUrl) {
      <app-dialog [open]="videoOpen()" [heading]="settings().videoTitle ?? ''" [wide]="true" (close)="videoOpen.set(false)">
        @if (videoOpen()) {
          <div class="video-frame">
            <!-- docs/42 §3: YouTube's embed refuses to play (Error 153)
                 without a referrer. server.ts sets the page's
                 Referrer-Policy; this pins the frame's own. -->
            <iframe
              [src]="safeIntroUrl()"
              [title]="settings().videoTitle || dict().watch"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowfullscreen
            ></iframe>
          </div>
        }
      </app-dialog>
    }
  `,
})
export class HeroComponent implements OnInit {
  private readonly localeSvc = inject(LocaleService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly api = inject(ApiService);
  private readonly document = inject(DOCUMENT);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));

  /** Shared by the <app-img> and its preload below, which must agree. */
  readonly coverSizes = '(min-width: 980px) 45vw, 100vw';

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
  /**
   * W4: the published languages (already on the /home payload), whose
   * names ride the background art's waves — in the current locale, at most
   * ART_MAX_NAMES. Optional so the hero renders without them.
   */
  readonly languages = input<readonly Language[]>([]);
  readonly artNames = computed(() => this.languages().slice(0, ART_MAX_NAMES).map((l) => l.name));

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
    //
    // A3 (docs/39 P1 item 4): the live site shows "0 مادة في المكتبة" as
    // one of exactly three facts today, permanently, until the library has
    // items — a zero-value fact is noise, not information, so it's
    // filtered here rather than left for `library-teaser.component.ts`'s
    // own zero-state to be the only place this is handled.
    return dict.home.facts.map((pair, i) => ({ value: values[i] ?? 0, label: pair.join(' ') })).filter((f) => f.value > 0);
  });

  // Bound only from `settings().introEmbedUrl`, which the API already
  // resolves server-side to one of three CSP-allowed origins (D-12) — never
  // built from `introSourceUrl`. safeEmbedUrl() (plan L10) is belt-and-
  // braces over that server-side guarantee and the real enforcement layer,
  // `frame-src` itself.
  /**
   * Perf pass 1.2: when the hero shows the video cover, that image is the
   * page's largest paint. The server render adds a high-priority preload
   * for it to <head>, so the browser starts it while still parsing the
   * header and the inline critical CSS above the <img>. Server only: on a
   * client-side navigation the <img> itself is already in the DOM.
   */
  ngOnInit(): void {
    const cover = this.settings().introEmbedUrl ? this.settings().introCoverAsset : null;
    if (!this.isServer || !cover?.publicId) return;
    const link = this.document.createElement('link');
    link.rel = 'preload';
    link.setAttribute('as', 'image');
    link.setAttribute('imagesrcset', variantSrcset((variant) => this.api.fileUrl(cover.publicId, variant)));
    link.setAttribute('imagesizes', this.coverSizes);
    link.setAttribute('fetchpriority', 'high');
    this.document.head.appendChild(link);
  }

  readonly safeIntroUrl = computed(() => {
    const url = safeEmbedUrl(this.settings().introEmbedUrl);
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
}
