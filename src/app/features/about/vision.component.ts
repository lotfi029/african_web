import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { RevealOnScrollDirective } from '../../shared/directives/reveal-on-scroll.directive';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ICON_NAMES, IconComponent, type IconName } from '../../shared/ui/icon/icon.component';
import type { AboutItem, HomePayload } from '../../core/api-types.public';
import { ABOUT_PAGE_STYLES } from './about-page.styles';

const PILLAR_ICONS: IconName[] = ['globe', 'book', 'users', 'heart', 'chart', 'shield'];

/**
 * `/:lang/about/vision` — «من نحن» → «الرؤية». The dashboard's `vision`
 * about items (API 022): the first is the headline statement, the rest are
 * the vision's pillars.
 */
@Component({
  selector: 'app-vision-page',
  imports: [RouterLink, RevealOnScrollDirective, EmptyStateComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ab-hero">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
          <a [routerLink]="['/', locale(), 'about']">{{ dict().nav.about }}</a><span>/</span>
          <span>{{ dict().aboutMenu.vision }}</span>
        </nav>
        <span class="ab-eyebrow">{{ dict().nav.about }}</span>
        <h1>{{ dict().aboutMenu.vision }}</h1>
        <p class="ab-lede">{{ v().lede }}</p>
      </div>
    </header>

    @if (headline(); as h) {
      <section class="ab-section" aria-labelledby="vs-statement">
        <div class="wrap">
          <article class="ab-quote vs-statement rv" appRevealOnScroll>
            <span class="ab-kicker">{{ dict().aboutPage.visionT }}</span>
            <h2 id="vs-statement">{{ h.title }}</h2>
            @if (h.body) {
              <p>{{ h.body }}</p>
            }
          </article>
        </div>
      </section>

      @if (pillars().length) {
        <section class="ab-section" aria-labelledby="vs-pillars">
          <div class="wrap">
            <div class="ab-head"><h2 id="vs-pillars">{{ v().pillarsT }}</h2></div>
            <ol class="vs-pillars rv stagger" appRevealOnScroll>
              @for (pl of pillars(); track pl.id; let i = $index) {
                <li class="ab-card">
                  <span class="vs-ic"><app-icon [name]="iconFor(pl, i)" /></span>
                  <h3>{{ pl.title }}</h3>
                  @if (pl.body) {
                    <p>{{ pl.body }}</p>
                  }
                </li>
              }
            </ol>
          </div>
        </section>
      }
    } @else {
      <div class="wrap wrap-pad"><app-empty-state [title]="v().empty" /></div>
    }

    <section class="ab-section">
      <div class="wrap">
        <a class="ab-more" [routerLink]="['/', locale(), 'about']"><span aria-hidden="true">{{ back() }}</span> {{ v().backAbout }}</a>
      </div>
    </section>
  `,
  styles: [
    ABOUT_PAGE_STYLES,
    `
      .vs-statement { padding: clamp(28px, 5vw, 48px); text-align: center; }
      .vs-statement h2 {
        margin: 0 auto 12px;
        max-width: 30ch;
        font-size: clamp(1.45rem, 3.4vw, 2.2rem);
        line-height: 1.55;
        color: var(--heading);
      }
      .vs-statement p { max-width: 65ch; margin: 0 auto; font-size: 1.1rem; }
      .vs-statement .ab-kicker { margin-bottom: 14px; }

      .vs-pillars {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 18px;
        grid-template-columns: minmax(0, 1fr);
      }
      @media (min-width: 640px) {
        .vs-pillars { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (min-width: 1000px) {
        .vs-pillars { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      .vs-pillars .ab-card { border-top: 3px solid var(--sand); transition: transform 0.3s var(--ease), box-shadow 0.3s var(--ease); }
      .vs-pillars .ab-card:hover { transform: translateY(-3px); box-shadow: var(--sh-2); }
      .vs-ic {
        display: inline-grid;
        place-items: center;
        width: 46px;
        height: 46px;
        margin-bottom: 12px;
        border-radius: 14px;
        color: var(--accent);
        background: color-mix(in srgb, var(--accent) 11%, transparent);
      }
      .vs-ic app-icon { display: inline-flex; width: 22px; height: 22px; }
    `,
  ],
})
export class VisionComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);

  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly v = computed(() => this.dict().visionPage);
  readonly back = computed(() => (this.locale() === 'ar' ? '→' : '←'));

  private readonly home = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['home'] as HomePayload | null)));
  /** Absent from an API before migration 022. */
  private readonly items = computed(() => this.home()?.aboutItems?.vision ?? []);
  readonly headline = computed(() => this.items()[0] ?? null);
  readonly pillars = computed(() => this.items().slice(1));

  constructor() {
    effect(() => {
      const dict = this.dict();
      const locale = this.locale();
      const description = this.headline()?.body || this.headline()?.title || dict.visionPage.lede;
      untracked(() => this.seo.set({ title: `${dict.aboutMenu.vision} — ${dict.short}`, description, path: '/about/vision', locale }));
    });
  }

  iconFor(item: AboutItem, index: number): IconName {
    return item.icon && ICON_NAMES.has(item.icon as IconName) ? (item.icon as IconName) : PILLAR_ICONS[index % PILLAR_ICONS.length];
  }
}
