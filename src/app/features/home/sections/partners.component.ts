import { ChangeDetectionStrategy, Component, DestroyRef, ViewEncapsulation, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { PartnerCardComponent } from '../../partners/partner-card.component';
import { PartnersSpotlightComponent } from './partners-spotlight.component';
import type { HomePayload, Partner } from '../../../core/api-types.public';

/** How many tiles one half of the moving belt holds at least, so the loop
 *  always overfills a wide screen even with only one or two partners. */
const BELT_MIN_HALF = 10;
/** Seconds each tile takes to pass — the belt's speed stays the same
 *  whatever the number of partners. */
const BELT_SECONDS_PER_TILE = 3.2;

/**
 * Doc 52 §3.3: the landing page's partners — the ones marked "show on the
 * landing page", in their own order and number (both set in the admin).
 * `meta.style` picks a moving logo belt, partner cards or (W7) one
 * featured partner that rotates (partners-spotlight.component.ts); every item
 * links to the partner's page here. "View all partners" shows when the
 * partners page has more than this section does.
 *
 * The logo belt: the server (and anyone with reduced motion) gets a calm,
 * centred row of the real partners only. After the first render in a
 * browser that allows motion, copies are appended and the row becomes an
 * endless belt that pauses on hover/focus. The copies are aria-hidden and
 * out of the tab order, so screen readers and keyboards meet each partner
 * exactly once.
 */
@Component({
  selector: 'app-home-partners',
  imports: [RouterLink, RevealOnScrollDirective, ImgComponent, PartnerCardComponent, PartnersSpotlightComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like components.css: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  styles: `
#partners .sec-head .lede{margin:10px 0 0}

/* ---- the belt ---- */
.pbelt{position:relative;overflow:hidden;padding:14px 0 18px}
.pbelt.is-live{
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 9%,#000 91%,transparent 100%);
          mask-image:linear-gradient(to right,transparent 0,#000 9%,#000 91%,transparent 100%)}
.pbelt-track{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:18px}
.pbelt.is-live .pbelt-track{flex-wrap:nowrap;justify-content:flex-start;gap:0;width:max-content;
  animation:pbelt-ltr var(--pbelt-dur,32s) linear infinite;will-change:transform}
/* No gap on the moving track: each tile carries its own trailing space, so
   both halves are exactly the same width and -50% lands seamlessly. */
.pbelt.is-live .pbelt-track>li{padding-inline-end:18px}
html[dir=rtl] .pbelt.is-live .pbelt-track{animation-name:pbelt-rtl}
.pbelt.is-live:hover .pbelt-track,.pbelt.is-live:focus-within .pbelt-track{animation-play-state:paused}
@keyframes pbelt-ltr{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
@keyframes pbelt-rtl{from{transform:translate3d(0,0,0)}to{transform:translate3d(50%,0,0)}}

/* ---- one tile ---- */
.plogo{display:flex;flex-direction:column;align-items:stretch;gap:12px;width:200px;padding:12px 12px 14px;
  border-radius:var(--r2);background:var(--surface);border:1px solid var(--line);box-shadow:var(--sh-1);
  text-decoration:none;color:var(--text-2);
  transition:transform .35s var(--ease),border-color .35s var(--ease),box-shadow .35s var(--ease),color .2s var(--ease)}
.plogo-img{position:relative;height:104px;padding:14px;background:var(--logo-plate);border-radius:var(--r);
  display:grid;place-items:center;overflow:hidden}
.plogo-img app-img,.plogo-img img,.plogo-img svg{display:block;width:100%;height:100%;object-fit:contain;
  transition:transform .45s var(--ease)}
/* A soft sheen that sweeps across the plate on hover. */
.plogo-img::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%);
  transform:translateX(-120%);transition:transform .8s var(--ease)}
.plogo-name{font-size:.86rem;font-weight:500;text-align:center;line-height:1.45;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plogo:hover,.plogo:focus-visible{transform:translateY(-5px);border-color:var(--accent-line);box-shadow:var(--sh-2);color:var(--accent)}
.plogo:hover .plogo-img img,.plogo:focus-visible .plogo-img img{transform:scale(1.06)}
.plogo:hover .plogo-img::after,.plogo:focus-visible .plogo-img::after{transform:translateX(120%)}
.plogo:focus-visible{outline:none;box-shadow:var(--sh-2),var(--ring)}

@media(max-width:599.98px){
  .plogo{width:156px;padding:10px 10px 12px;gap:10px}
  .plogo-img{height:84px;padding:10px}
  .pbelt.is-live .pbelt-track>li{padding-inline-end:12px}
  .pbelt-track{gap:12px}
}
  `,
  template: `
    <section>
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 class="h2">{{ dict().home.partT }}</h2>
            <p class="lede">{{ dict().partners.lede }}</p>
          </div>
          @if (showViewAll()) {
            <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'partners']">{{ dict().partners.all }} <span class="arr" aria-hidden="true">→</span></a>
          }
        </div>
        @if (style() === 'spotlight') {
          <!-- W7 (design C): one featured partner, rotating, with a picker. -->
          <app-partners-spotlight [partners]="partners()" />
        } @else if (style() !== 'logos') {
          <div class="pgrid rv stagger" appRevealOnScroll>
            @for (p of partners(); track p.id) {
              <app-partner-card [partner]="p" />
            }
          </div>
        }
      </div>
      @if (style() === 'logos') {
        <!-- The moving belt runs edge to edge (faded at both ends); the
             static row sits in the usual .wrap width. -->
        <div class="pbelt rv" appRevealOnScroll [class.is-live]="moving()" [class.wrap]="!moving()" [style.--pbelt-dur]="duration()">
          <ul class="pbelt-track">
            @for (p of partners(); track p.id) {
              <li>
                <a class="plogo" [routerLink]="['/', locale(), 'partners', p.slug]" [attr.aria-label]="p.name" [attr.title]="p.name">
                  <span class="plogo-img"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="200px" kind="logo" /></span>
                  <span class="plogo-name" aria-hidden="true">{{ p.name }}</span>
                </a>
              </li>
            }
            @if (moving()) {
              @for (p of copies(); track $index) {
                <li aria-hidden="true">
                  <a class="plogo" [routerLink]="['/', locale(), 'partners', p.slug]" tabindex="-1" [attr.title]="p.name">
                    <span class="plogo-img"><app-img [publicId]="p.logoAsset?.publicId" alt="" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="200px" kind="logo" /></span>
                    <span class="plogo-name">{{ p.name }}</span>
                  </a>
                </li>
              }
            }
          </ul>
        </div>
      }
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

  /** Browser only, and only when the visitor allows motion. */
  private readonly motionOk = signal(false);
  readonly moving = computed(() => this.motionOk() && this.partners().length > 0);

  /** How many times the partner list repeats inside one half of the belt. */
  private readonly reps = computed(() => {
    const n = this.partners().length;
    return n ? Math.max(1, Math.ceil(BELT_MIN_HALF / n)) : 0;
  });

  /** Everything after the real partners: the rest of the first half, then
   *  the whole second half — the belt is two identical halves. */
  readonly copies = computed(() => {
    const list = this.partners();
    const total = list.length * this.reps() * 2;
    const out: Partner[] = [];
    for (let i = list.length; i < total; i++) out.push(list[i % list.length]);
    return out;
  });

  readonly duration = computed(() => `${Math.round(this.partners().length * this.reps() * BELT_SECONDS_PER_TILE)}s`);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (!mq) return;
      this.motionOk.set(!mq.matches);
      const onChange = (e: MediaQueryListEvent) => this.motionOk.set(!e.matches);
      mq.addEventListener?.('change', onChange);
      destroyRef.onDestroy(() => mq.removeEventListener?.('change', onChange));
    });
  }
}
