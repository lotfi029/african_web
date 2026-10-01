import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { channelIcon, channelLink } from '../../../core/channel';
import { ChannelIconComponent } from '../channel-icon/channel-icon.component';
import type { Channel } from '../../../core/api-types.public';

/**
 * The social accounts as a row of icon links (footer; doc 46 F2 contact
 * page). Doc 50 §5.3: the icon is the channel's own `icon` and the link its
 * API-built `href` — no more guessing from the URL or the label. Only
 * channels with a link show; each opens in a new tab and is named by its
 * label (icon only). `round` gives the contact page's 44px circles.
 */
@Component({
  selector: 'app-social-links',
  imports: [ChannelIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (linked().length) {
      <div class="soc" [class.dark]="dark()" [class.round]="round()">
        @for (c of linked(); track c.channel.id) {
          <a [href]="c.href" target="_blank" rel="noopener noreferrer" [attr.aria-label]="c.channel.label">
            <app-channel-icon [name]="c.icon" />
          </a>
        }
      </div>
    }
  `,
})
export class SocialLinksComponent {
  readonly channels = input.required<Channel[]>();
  readonly dark = input(false);
  readonly round = input(false);

  readonly linked = computed(() =>
    this.channels()
      .filter((c) => c.type === 'social')
      .map((channel) => ({ channel, href: channelLink(channel), icon: channelIcon(channel) }))
      .filter((c): c is { channel: Channel; href: string; icon: ReturnType<typeof channelIcon> } => !!c.href),
  );
}
