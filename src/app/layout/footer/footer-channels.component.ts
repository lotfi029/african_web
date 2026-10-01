import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { channelIcon, channelLink, isExternalLink, isLatinChannel } from '../../core/channel';
import { ChannelIconComponent } from '../../shared/ui/channel-icon/channel-icon.component';
import { SocialLinksComponent } from '../../shared/ui/social-links/social-links.component';
import type { Channel } from '../../core/api-types.public';

/**
 * Doc 50 §5.3: the footer's contact lines (icon + text, the API's icon and
 * href; Latin values ltr) and its social icons. Its own component so the
 * footer can `@defer` it with incremental hydration: the server still
 * renders it in full, but the icon set's brand paths load in a lazy chunk
 * instead of the initial bundle.
 */
@Component({
  selector: 'app-footer-channels',
  imports: [ChannelIconComponent, SocialLinksComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (c of contacts(); track c.id) {
      @if (link(c); as href) {
        <a class="foot-ch" [href]="href" [attr.dir]="latin(c) ? 'ltr' : null" [attr.target]="external(href) ? '_blank' : null" [attr.rel]="external(href) ? 'noopener noreferrer' : null"
          ><app-channel-icon [name]="icon(c)" /><span>{{ c.value ?? c.label }}</span></a
        >
      } @else {
        <span class="foot-ch" [attr.dir]="latin(c) ? 'ltr' : null"><app-channel-icon [name]="icon(c)" /><span>{{ c.value ?? c.label }}</span></span>
      }
    }
    <app-social-links [channels]="social()" [dark]="true" />
  `,
})
export class FooterChannelsComponent {
  readonly contacts = input.required<Channel[]>();
  readonly social = input.required<Channel[]>();
  readonly icon = channelIcon;
  readonly link = channelLink;
  readonly external = isExternalLink;
  readonly latin = isLatinChannel;
}
