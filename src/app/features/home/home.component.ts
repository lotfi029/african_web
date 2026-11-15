import { ChangeDetectionStrategy, Component, DOCUMENT, PLATFORM_ID, afterEveryRender, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { messageFor } from '../../core/error-messages';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { HeroComponent } from './sections/hero.component';
import { LanguageStripComponent } from './sections/language-strip.component';
import { StatsComponent } from './sections/stats.component';
import { LibraryTeaserComponent } from './sections/library-teaser.component';
import { NewsComponent } from './sections/news.component';
import { BeneficiariesTeaserComponent } from './sections/beneficiaries-teaser.component';
import { ProductsComponent } from './sections/products.component';
import { AboutComponent } from './sections/about.component';
import { FeaturesComponent } from './sections/features.component';
import { PartnersComponent } from './sections/partners.component';
import { ContactComponent } from './sections/contact.component';
import type { HomePayload } from '../../core/api-types.public';

@Component({
  selector: 'app-home',
  imports: [
    EmptyStateComponent,
    HeroComponent,
    LanguageStripComponent,
    StatsComponent,
    LibraryTeaserComponent,
    NewsComponent,
    BeneficiariesTeaserComponent,
    ProductsComponent,
    AboutComponent,
    FeaturesComponent,
    PartnersComponent,
    ContactComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (payload(); as p) {
      <app-home-hero [settings]="p.settings" [languageCount]="p.languages.length" [libraryTotal]="libraryTotal(p)" [governance]="p.governance" [languages]="p.languages" />
      <app-home-language-strip [languages]="p.languages" />
      <!-- Perf pass 1.1: everything below the fold is a @defer block — see the class comment. -->
      <div class="defer-anchor" id="stats">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-stats [stats]="p.stats" />
        } @placeholder {
          <div class="defer-ph defer-ph--stats"></div>
        }
      </div>
      <div class="defer-anchor" id="library">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-library-teaser [counts]="p.library.counts" [latest]="p.library.latest" />
        } @placeholder {
          <div class="defer-ph defer-ph--library"></div>
        }
      </div>
      <div class="defer-anchor" id="news">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-news [news]="p.news" />
        } @placeholder {
          <div class="defer-ph defer-ph--news"></div>
        }
      </div>
      <div class="defer-anchor" id="beneficiaries">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-beneficiaries [latest]="p.beneficiaries.latest" />
        } @placeholder {
          <div class="defer-ph defer-ph--beneficiaries"></div>
        }
      </div>
      <!-- «مجالات عملنا»: #products is kept for old links, #work-fields is the new name. -->
      <div class="defer-anchor" id="products">
        <span id="work-fields" class="anchor-alias"></span>
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-products [products]="p.products" />
        } @placeholder {
          <div class="defer-ph defer-ph--products"></div>
        }
      </div>
      <div class="defer-anchor" id="about">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-about [visions]="p.aboutItems.vision ?? []" [missions]="p.aboutItems.mission" [values]="p.aboutItems.value" />
        } @placeholder {
          <div class="defer-ph defer-ph--about"></div>
        }
      </div>
      <div class="defer-anchor" id="features">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-features [features]="p.aboutItems.feature" />
        } @placeholder {
          <div class="defer-ph defer-ph--features"></div>
        }
      </div>
      <div class="defer-anchor" id="partners">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-partners [partners]="p.partners" [meta]="p.partnersMeta" />
        } @placeholder {
          <div class="defer-ph defer-ph--partners"></div>
        }
      </div>
      <div class="defer-anchor" id="contact">
        @defer (on viewport; on idle; hydrate on idle) {
          <app-home-contact [channels]="p.channels" />
        } @placeholder {
          <div class="defer-ph defer-ph--contact"></div>
        }
      </div>
    } @else if (payload() === null) {
      <div class="wrap state-pad">
        <app-empty-state [title]="loadErrorMessage()" />
      </div>
    }
  `,
})
/**
 * Perf pass 1.1: the hero and the language strip render and hydrate with
 * the page; the nine sections below them are `@defer` blocks, each its own
 * lazy chunk.
 *
 * - Server render / first visit: incremental hydration (app.config.ts)
 *   still renders their full HTML on the server — crawlers and the first
 *   paint see everything — and `hydrate on idle` hydrates each one once the
 *   browser is idle, off the initial load's main-thread work. `on idle`
 *   rather than `on viewport` on purpose: RevealOnScrollDirective only
 *   animates a block it finds *below* the fold when it starts, so a block
 *   hydrated as it scrolls into view would just appear, losing the
 *   fade-in.
 * - Client-side navigation to home: each block renders when its
 *   placeholder reaches the viewport or the browser goes idle, whichever
 *   comes first, so the navigation itself paints the hero without waiting
 *   on nine sections' code.
 * - A client-side jump to a section (the header's «من نحن» → `/ar#about`
 *   from another page): the router scrolls while the blocks above the
 *   target may still be placeholders, and the target moves when they
 *   render. scrollToFragmentOnceRendered() scrolls to it once more after
 *   the last placeholder is gone.
 *
 * Every section's `id` lives on the `.defer-anchor` wrapper, outside the
 * block, so a `#fragment` (the header's «من نحن», the admin's "view on
 * site" links) always has a target, rendered or not. The placeholders'
 * heights (components.css, `.defer-ph--*`) are measured from the real
 * sections so that, until a block renders, the page below doesn't jump.
 * PartnersComponent's timers start in afterNextRender, i.e. once its block
 * renders — intended (design plan W7).
 */
export class HomeComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);

  // Resolved on the parent `:lang` route now (plan W2-3), not on this
  // page's own route — visible here via `paramsInheritanceStrategy: 'always'`
  // (app.config.ts). Same data, same 'home' key as footer.component.ts and
  // gate.component.ts now read; only one /home fetch happens per shell
  // activation instead of every consumer fetching it independently.
  readonly payload = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  // The resolver already normalises any `/home` failure to `null` before
  // navigation completes (plan W0-2), so there is no live ApiError here to
  // read a specific `uiMessage` from — reuse the interceptor's own generic
  // fallback copy instead of duplicating it.
  readonly loadErrorMessage = () => messageFor(undefined, this.localeSvc.locale());

  libraryTotal(p: HomePayload): number {
    return Object.values(p.library.counts).reduce((a, b) => a + b, 0);
  }

  constructor() {
    const dict = this.localeSvc.dict();
    this.seo.set({
      title: dict.full,
      description: dict.home.libL,
      path: '',
      locale: this.localeSvc.locale(),
    });
    this.scrollToFragmentOnceRendered();
  }

  /**
   * See the class comment. Only for a visit that arrives with a fragment;
   * gives up after 5s, and never fights the visitor: any wheel, touch or
   * key press first cancels it. On a server-rendered first load there are
   * no placeholders, so this lands where the browser already put it.
   */
  private scrollToFragmentOnceRendered(): void {
    const fragment = this.route.snapshot.fragment;
    if (!fragment || !isPlatformBrowser(inject(PLATFORM_ID))) return;
    const doc = inject(DOCUMENT);
    const deadline = performance.now() + 5_000;
    const userEvents = ['wheel', 'touchstart', 'keydown'] as const;
    const stop = () => {
      ref.destroy();
      userEvents.forEach((type) => doc.removeEventListener(type, stop));
    };
    userEvents.forEach((type) => doc.addEventListener(type, stop, { passive: true, once: true }));
    const ref = afterEveryRender(() => {
      if (performance.now() > deadline) return stop();
      if (doc.querySelector('app-home .defer-ph')) return;
      // scrollIntoView, not ViewportScroller.scrollToAnchor: only the former
      // honours the anchor's scroll-margin-top (clear of the sticky header).
      doc.getElementById(fragment)?.scrollIntoView({ block: 'start' });
      stop();
    });
  }
}
