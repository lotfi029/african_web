import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { buildMapEmbed } from '../../core/map-embed';
import type { HomePayload } from '../../core/api-types.public';

import { ChannelIconComponent } from '../../shared/ui/channel-icon/channel-icon.component';
import { ContactFormComponent } from './contact-form.component';
import { channelIcon, channelLink, isExternalLink, isLatinChannel } from '../../core/channel';
import { SocialLinksComponent } from '../../shared/ui/social-links/social-links.component';

/** Moved to contact-form.component.ts with the form; re-exported for existing callers. */
export { PHONE_PATTERN } from './contact-form.component';

/** Kept for callers of the doc 46 name; doc 50 §5.3 moved the builder to core/channel.ts. */
export { legacyChannelHref as channelHref } from '../../core/channel';


/**
 * Doc 46 F2: `/:lang/contact` — ta3lom.sa's contact page (form on the start
 * side, a tinted aside with the channels, licence number, social accounts
 * and map on the end side), in darafrica's pieces. The home page keeps only
 * the channels and a link here, so this is the one contact form.
 */
@Component({
  selector: 'app-contact-page',
  imports: [RouterLink, SocialLinksComponent, ChannelIconComponent, ContactFormComponent],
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
          <app-contact-form idPrefix="ct" />
        </div>

        <aside class="ct-aside" [attr.aria-label]="c().asideT">
          <h2 class="ct-aside-t">{{ c().asideT }}</h2>
          <dl class="ct-dl">
            @for (ch of channels(); track ch.id) {
              <div>
                <dt>
                  <app-channel-icon class="ct-ic" [name]="icon(ch)" />
                  {{ ch.label }}
                </dt>
                <dd>
                  @if (href(ch); as h) {
                    <a [href]="h" [attr.dir]="isLatin(ch) ? 'ltr' : null" [attr.target]="external(h) ? '_blank' : null" [attr.rel]="external(h) ? 'noopener noreferrer' : null">{{ ch.value ?? ch.label }}</a>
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
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly c = computed(() => this.dict().contactPage);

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

  constructor() {
    effect(() => {
      const l = this.locale();
      untracked(() => this.seo.set({ title: `${this.dict().nav.contact} — ${this.dict().short}`, description: this.c().lede, path: '/contact', locale: l }));
    });
  }

  readonly icon = channelIcon;
  readonly href = channelLink;
  readonly external = isExternalLink;
  readonly isLatin = isLatinChannel;
}
