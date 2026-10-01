import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { LIBRARY_TYPES, GOVERNANCE_PAGES } from '../../core/nav-data';
import { LogoComponent } from '../../shared/ui/logo/logo.component';
import { SocialLinksComponent } from '../../shared/ui/social-links/social-links.component';
import { ChannelIconComponent } from '../../shared/ui/channel-icon/channel-icon.component';
import { channelIcon, channelLink, isExternalLink, isLatinChannel } from '../../core/channel';
import type { Channel, HomePayload } from '../../core/api-types.public';

/**
 * Doc 46 C4-4: two channel rows holding the same number printed it twice.
 * Keeps the first of each `type + value` (spaces and case ignored, so
 * "056 168 0733" and "0561680733" count as one).
 */
export function dedupeChannels(channels: Channel[]): Channel[] {
  const seen = new Set<string>();
  return channels.filter((c) => {
    const key = `${c.type}|${(c.value ?? c.label ?? '').replace(/\s+/g, '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

@Component({
  selector: 'app-footer',
  imports: [RouterLink, LogoComponent, SocialLinksComponent, ChannelIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer>
      <div class="wrap">
        <div class="grid">
          <div>
            <div class="foot-logo"><app-logo variant="mono" /></div>
            <p>{{ dict().footer.about }}</p>
            <!-- Doc 50 §5.3: icon + text, the API's icon and href; Latin values ltr. -->
            @for (c of nonSocialChannels(); track c.id) {
              @if (link(c); as href) {
                <a class="foot-ch" [href]="href" [attr.dir]="latin(c) ? 'ltr' : null" [attr.target]="external(href) ? '_blank' : null" [attr.rel]="external(href) ? 'noopener noreferrer' : null"
                  ><app-channel-icon [name]="icon(c)" /><span>{{ c.value ?? c.label }}</span></a
                >
              } @else {
                <span class="foot-ch" [attr.dir]="latin(c) ? 'ltr' : null"><app-channel-icon [name]="icon(c)" /><span>{{ c.value ?? c.label }}</span></span>
              }
            }
            <app-social-links [channels]="socialChannels()" [dark]="true" />
          </div>
          <div>
            <h4>{{ dict().footer.quick }}</h4>
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a>
            @for (type of libraryTypes; track type) {
              <a [routerLink]="['/', locale(), 'library', type]">{{ dict().lib[type] }}</a>
            }
            <!-- Doc 50 §2.7: News isn't in the top nav, so it lives here. -->
            <a [routerLink]="['/', locale(), 'news']">{{ dict().nav.news }}</a>
            <a [routerLink]="['/', locale(), 'beneficiaries']">{{ dict().nav.beneficiaries }}</a>
            <a [routerLink]="['/', locale(), 'gate']">{{ dict().nav.gate }}</a>
            <!-- Doc 46 F2/F3. -->
            <a [routerLink]="['/', locale(), 'contact']">{{ dict().nav.contact }}</a>
            <a [routerLink]="['/', locale(), 'donate']">{{ dict().nav.donate }}</a>
          </div>
          <div>
            <h4>{{ dict().footer.gov }}</h4>
            @for (page of governancePages; track page.slug) {
              <a [routerLink]="['/', locale(), 'governance', page.slug]">{{ dict().gov[page.slug] }}</a>
            }
          </div>
        </div>
        <div class="foot-bottom">
          <span>{{ dict().footer.rights }} © {{ currentYear }}</span>
          @if (settings()?.licenceNo; as lic) {
            <!-- Doc 46 F1: the licence number leads to the licences page. -->
            <a [routerLink]="['/', locale(), 'governance', 'licensing']">{{ dict().govPage.licNo }}: <bdi dir="ltr">{{ lic }}</bdi></a>
          }
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);

  readonly libraryTypes = LIBRARY_TYPES;
  readonly governancePages = GOVERNANCE_PAGES;
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;

  // A getter, not a field computed once at construction (plan L2): a
  // field would freeze the year at whenever this component instance was
  // first created, which for a long-lived SSR process is whenever it
  // happened to serve its first request — stale for every later request
  // once a year boundary passes. UTC-pinned, not the runtime's local
  // zone, for the same reason core/format.ts's DATE_FORMATTER is: the
  // server and a visitor's browser in a different African timezone can
  // disagree on the current date near midnight UTC, which would render
  // as a hydration mismatch here otherwise.
  get currentYear(): number {
    return new Date().getUTCFullYear();
  }

  // Resolved once per shell activation, not fetched here at all anymore
  // (plan W2-3) — the footer renders on every route, so its own
  // independent `resource()` call used to re-request the entire nine-section
  // /home payload on every single page just to read two fields, duplicating
  // the home page's own fetch of the same endpoint whenever they landed
  // together. `ActivatedRoute` here resolves to the shell's own `:lang`
  // route (the footer is a plain template child of ShellComponent, not a
  // routed one), which is exactly where home.resolver.ts's result now
  // lives — see app.routes.ts and app.config.ts's
  // `paramsInheritanceStrategy`.
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));

  // computed(), not plain arrow functions (the original code re-ran a fresh
  // .filter() on every change-detection pass regardless of whether `home`
  // had actually changed) — these now only recompute when the underlying
  // signal does.
  readonly settings = computed(() => this.home()?.settings);
  readonly socialChannels = computed(() => (this.home()?.channels ?? []).filter((c) => c.type === 'social'));
  // FR-C-05 (plan W1-6): channels are meant to be data, not code — adding
  // one in the dashboard should make it appear in both the contact section
  // and the footer. Only `social` ever reached the footer; a phone,
  // WhatsApp or email channel never did. Mirrors contact.component.ts's
  // existing `nonSocialChannels()`.
  readonly icon = channelIcon;
  readonly link = channelLink;
  readonly external = isExternalLink;
  readonly latin = isLatinChannel;
  readonly nonSocialChannels = computed(() => dedupeChannels((this.home()?.channels ?? []).filter((c) => c.type !== 'social')));

}
