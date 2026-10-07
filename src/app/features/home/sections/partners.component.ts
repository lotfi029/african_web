import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { PartnerCardComponent } from '../../partners/partner-card.component';
import type { HomePayload, Partner } from '../../../core/api-types.public';

/**
 * Doc 52 §3.3: the landing page's partners — the ones marked "show on the
 * landing page", in their own order and number (both set in the admin).
 * `meta.style` picks a compact logo strip or partner cards; every item
 * links to the partner's page here. "View all partners" shows when the
 * partners page has more than this section does.
 */
@Component({
  selector: 'app-home-partners',
  imports: [RouterLink, RevealOnScrollDirective, ImgComponent, PartnerCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like components.css: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  // The logo strip; names always shown below 768px or without hover.
  styles: `
.plogos{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:12px}
.plogo{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 8px;border-radius:var(--r2);text-decoration:none;color:var(--text-2)}
.plogo:hover,.plogo:focus-visible{background:var(--surface-2);color:var(--accent)}
.plogo-img{width:72px;height:72px;padding:8px;background:var(--logo-plate);border-radius:var(--r);display:grid;place-items:center;overflow:hidden}
.plogo-img app-img,.plogo-img img,.plogo-img svg{display:block;width:100%;height:100%;object-fit:contain}
.plogo-name{font-size:.82rem;text-align:center;line-height:1.4}
@media(min-width:768px) and (hover:hover){.plogo-name{opacity:0;transition:opacity .2s var(--ease)}.plogo:hover .plogo-name,.plogo:focus-visible .plogo-name{opacity:1}}
  `,
  template: `
    <section id="partners">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().home.partT }}</span>
            <h2 class="h2">{{ dict().home.partT }}</h2>
          </div>
          @if (showViewAll()) {
            <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'partners']">{{ dict().partners.all }} <span class="arr" aria-hidden="true">→</span></a>
          }
        </div>
        @if (style() === 'logos') {
          <!-- The name shows under each logo on small screens (no hover on
               touch) and on hover/focus from 768px; the link always carries
               it as its accessible name. -->
          <ul class="plogos rv stagger" appRevealOnScroll>
            @for (p of partners(); track p.id) {
              <li>
                <a class="plogo" [routerLink]="['/', locale(), 'partners', p.slug]" [attr.aria-label]="p.name">
                  <span class="plogo-img"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="72px" kind="logo" /></span>
                  <span class="plogo-name" aria-hidden="true">{{ p.name }}</span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="pgrid rv stagger" appRevealOnScroll>
            @for (p of partners(); track p.id) {
              <app-partner-card [partner]="p" />
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class PartnersComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly partners = input.required<Partner[]>();
  /** HomePayload.partnersMeta — absent from an API older than doc 51 PR G. */
  readonly meta = input<HomePayload['partnersMeta']>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly style = computed(() => this.meta()?.style ?? 'cards');
  // Whenever the partners page lists anyone: the landing page's set is
  // chosen apart from it (showOnHome vs showOnPage), so its size says
  // nothing about what the page adds — and the page carries the intro.
  readonly showViewAll = computed(() => (this.meta()?.total ?? 0) > 0);
}
