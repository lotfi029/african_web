import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import type { Channel } from '../../../core/api-types.public';
import { ChannelIconComponent } from '../../../shared/ui/channel-icon/channel-icon.component';
import { channelIcon, channelLink, isExternalLink, isLatinChannel } from '../../../core/channel';
import { ContactFormComponent } from '../../contact/contact-form.component';

/**
 * The home page's contact section: the channels on a teal panel beside the
 * contact form. The form is the same component the contact page uses
 * (features/contact/contact-form.component.ts), so there is still one form
 * to maintain. The `#contact` id stays, so `/:lang#contact` links land here.
 */
@Component({
  selector: 'app-home-contact',
  imports: [RouterLink, RevealOnScrollDirective, ChannelIconComponent, ContactFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top">
      <div class="wrap hc-split rv" appRevealOnScroll>
        <div class="hc-panel">
          <div>
            <h2 class="h2">{{ dict().home.contactT }}</h2>
            <p>{{ dict().home.contactL }}</p>
          </div>
          @if (nonSocialChannels().length) {
            <ul class="hc-ch">
              @for (c of nonSocialChannels(); track c.id) {
                <li>
                  <span class="ic" aria-hidden="true"><app-channel-icon [name]="icon(c)" /></span>
                  <span>
                    <span class="lb">{{ c.label }}</span>
                    @if (link(c); as href) {
                      <a [href]="href" [attr.dir]="latin(c) ? 'ltr' : null" [attr.target]="external(href) ? '_blank' : null" [attr.rel]="external(href) ? 'noopener noreferrer' : null">{{ c.value }}</a>
                    } @else {
                      <span class="v" [attr.dir]="latin(c) ? 'ltr' : null">{{ c.value }}</span>
                    }
                  </span>
                </li>
              }
            </ul>
          }
          <a class="hc-more" [routerLink]="['/', locale(), 'contact']">{{ dict().nav.contact }} <span aria-hidden="true">{{ arrow() }}</span></a>
        </div>
        <div class="hc-form">
          <app-contact-form idPrefix="hct" />
        </div>
      </div>
    </section>
  `,
})
export class ContactComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly channels = input.required<Channel[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly icon = channelIcon;
  readonly link = channelLink;
  readonly external = isExternalLink;
  readonly latin = isLatinChannel;
  readonly nonSocialChannels = computed(() => this.channels().filter((c) => c.type !== 'social'));
  readonly arrow = computed(() => (this.locale() === 'ar' ? '←' : '→'));
}
