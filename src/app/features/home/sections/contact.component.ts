import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import type { Channel } from '../../../core/api-types.public';

/**
 * The home page's contact section. Doc 46 F2: the form moved to its own page
 * (`/:lang/contact`), so there is one form to maintain; this keeps the
 * channels and links there. The `#contact` id stays, so `/:lang#contact`
 * links still land here.
 */
@Component({
  selector: 'app-home-contact',
  imports: [RouterLink, RevealOnScrollDirective],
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
          <a class="btn btn-primary" [routerLink]="['/', locale(), 'contact']">{{ dict().contactPage.sendMsg }}</a>
        </div>
        @if (nonSocialChannels().length) {
          <div class="cbox rv" appRevealOnScroll>
            <dl class="dl-spaced home-ch">
              @for (c of nonSocialChannels(); track c.id) {
                <div>
                  <dt>{{ c.label }}</dt>
                  <dd dir="ltr">
                    @if (c.url) {
                      <a [href]="c.url">{{ c.value }}</a>
                    } @else {
                      <span>{{ c.value }}</span>
                    }
                  </dd>
                </div>
              }
            </dl>
          </div>
        }
      </div>
    </section>
  `,
})
export class ContactComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly channels = input.required<Channel[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly nonSocialChannels = computed(() => this.channels().filter((c) => c.type !== 'social'));
}
