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

const VALUE_ICONS: IconName[] = ['heart', 'shield', 'globe', 'users', 'book', 'scale'];

/**
 * `/:lang/about` — «من نحن» → «عن الجمعية». Its own page now (it used to be
 * only the home page's #about section): a hero band, the vision teaser and
 * the mission side by side, the goals as numbered cards, the values as icon
 * tiles, the association in numbers, and links to the vision, the org
 * structure and the licences. Everything is the dashboard's about items
 * (GET /home, already resolved on the parent route) — no extra request.
 */
@Component({
  selector: 'app-about-page',
  imports: [RouterLink, RevealOnScrollDirective, EmptyStateComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ab-hero">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().nav.about }}</span>
        </nav>
        <span class="ab-eyebrow">{{ dict().nav.about }}</span>
        <h1>{{ dict().aboutMenu.about }}</h1>
        <p class="ab-lede">{{ lede() }}</p>
        @if (stats().length) {
          <dl class="ab-stats">
            @for (s of stats(); track s.id) {
              <div>
                <dt>{{ s.label }}</dt>
                <dd>{{ s.value }}</dd>
              </div>
            }
          </dl>
        }
      </div>
    </header>

    @if (isEmpty()) {
      <div class="wrap wrap-pad"><app-empty-state [title]="p().empty" /></div>
    } @else {
      @if (vision() || missions().length) {
        <section class="ab-section" aria-labelledby="ab-vm">
          <div class="wrap">
            <h2 id="ab-vm" class="sr">{{ p().visionT }} · {{ p().missionT }}</h2>
            <div class="ab-vm rv stagger" appRevealOnScroll>
              @if (vision(); as v) {
                <article class="ab-quote">
                  <span class="ab-kicker">{{ p().visionT }}</span>
                  <h3>{{ v.title }}</h3>
                  @if (v.body) {
                    <p>{{ v.body }}</p>
                  }
                  <a class="ab-more" [routerLink]="['/', locale(), 'about', 'vision']">{{ p().visionMore }} <span aria-hidden="true">{{ arrow() }}</span></a>
                </article>
              }
              @if (missions().length) {
                <article class="ab-card ab-mission">
                  <span class="ab-ic"><app-icon name="msg" /></span>
                  <span class="ab-kicker">{{ p().missionT }}</span>
                  @for (m of missions(); track m.id) {
                    <h3>{{ m.title }}</h3>
                    @if (m.body) {
                      <p>{{ m.body }}</p>
                    }
                  }
                </article>
              }
            </div>
          </div>
        </section>
      }

      @if (goals().length) {
        <section class="ab-section" aria-labelledby="ab-goals">
          <div class="wrap">
            <div class="ab-head"><h2 id="ab-goals">{{ p().goalsT }}</h2></div>
            <ol class="ab-goals rv stagger" appRevealOnScroll>
              @for (g of goals(); track g.id; let i = $index) {
                <li class="ab-card">
                  <span class="ab-num" aria-hidden="true">{{ pad(i + 1) }}</span>
                  <h3>{{ g.title }}</h3>
                  @if (g.body) {
                    <p>{{ g.body }}</p>
                  }
                </li>
              }
            </ol>
          </div>
        </section>
      }

      @if (values().length) {
        <section class="ab-section" aria-labelledby="ab-values">
          <div class="wrap">
            <div class="ab-head"><h2 id="ab-values">{{ p().valuesT }}</h2></div>
            <ul class="ab-values rv stagger" appRevealOnScroll role="list">
              @for (v of values(); track v.id; let i = $index) {
                <li>
                  <span class="ab-ic"><app-icon [name]="iconFor(v, i)" /></span>
                  <div>
                    <h3>{{ v.title }}</h3>
                    @if (v.body) {
                      <p>{{ v.body }}</p>
                    }
                  </div>
                </li>
              }
            </ul>
          </div>
        </section>
      }
    }

    <section class="ab-section" aria-labelledby="ab-explore">
      <div class="wrap">
        <div class="ab-head"><h2 id="ab-explore">{{ p().exploreT }}</h2></div>
        <ul class="ab-explore" role="list">
          @for (e of explore(); track e.key) {
            <li>
              <a class="ab-card ab-link" [routerLink]="['/', locale(), ...e.path]">
                <span class="ab-ic"><app-icon [name]="e.icon" /></span>
                <span class="ab-link-t">{{ dict().aboutMenu[e.key] }}</span>
                <span class="ab-link-d">{{ e.desc }}</span>
                <span class="ab-go" aria-hidden="true">{{ arrow() }}</span>
              </a>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: [
    ABOUT_PAGE_STYLES,
    `
      .ab-stats {
        margin: 32px 0 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        max-width: 760px;
      }
      @media (min-width: 760px) {
        .ab-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      }
      .ab-stats > div {
        display: flex;
        flex-direction: column-reverse;
        gap: 2px;
        padding: 14px 16px;
        border-radius: var(--r2);
        background: color-mix(in srgb, #fff 10%, transparent);
        border: 1px solid color-mix(in srgb, #fff 18%, transparent);
      }
      .ab-stats dd { margin: 0; font-size: 1.6rem; font-weight: 700; color: #fff; font-variant-numeric: tabular-nums; }
      .ab-stats dt { font-size: 0.88rem; color: color-mix(in srgb, #fff 82%, transparent); }

      .ab-vm { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 900px) {
        .ab-vm { grid-template-columns: 1.15fr 1fr; align-items: stretch; }
      }
      .ab-mission { display: flex; flex-direction: column; gap: 6px; }
      .ab-mission h3 { margin-top: 6px; }
      .ab-kicker { display: block; font-size: 0.85rem; font-weight: 700; color: var(--accent); }

      .ab-ic {
        display: inline-grid;
        place-items: center;
        flex: none;
        width: 46px;
        height: 46px;
        border-radius: 14px;
        color: var(--accent);
        background: color-mix(in srgb, var(--accent) 11%, transparent);
      }
      .ab-ic app-icon { display: inline-flex; width: 22px; height: 22px; }

      .ab-goals {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 18px;
        grid-template-columns: minmax(0, 1fr);
        counter-reset: none;
      }
      @media (min-width: 640px) {
        .ab-goals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (min-width: 1000px) {
        .ab-goals { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      .ab-goals .ab-card { position: relative; padding-top: 22px; transition: transform 0.3s var(--ease), box-shadow 0.3s var(--ease); }
      .ab-goals .ab-card:hover { transform: translateY(-3px); box-shadow: var(--sh-2); }
      .ab-num {
        display: inline-block;
        margin-bottom: 12px;
        font-size: 1.5rem;
        font-weight: 800;
        line-height: 1;
        color: var(--sand);
        font-variant-numeric: tabular-nums;
      }

      .ab-values {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 14px;
        grid-template-columns: minmax(0, 1fr);
      }
      @media (min-width: 640px) {
        .ab-values { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (min-width: 1000px) {
        .ab-values { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      .ab-values li {
        display: flex;
        gap: 14px;
        align-items: flex-start;
        padding: 18px;
        border-radius: var(--r2);
        border: 1px solid var(--line);
        background: var(--surface);
      }
      .ab-values h3 { margin: 4px 0 4px; font-size: 1.05rem; color: var(--heading); }
      .ab-values p { margin: 0; font-size: 0.95rem; color: var(--text-2); line-height: 1.75; }

      .ab-explore {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 16px;
        grid-template-columns: minmax(0, 1fr);
      }
      @media (min-width: 760px) {
        .ab-explore { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      .ab-explore li { display: flex; }
      .ab-link {
        flex: 1;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas: 'ic t go' 'ic d go';
        column-gap: 14px;
        row-gap: 2px;
        align-items: center;
        color: inherit;
        text-decoration: none;
        transition: border-color 0.3s var(--ease), transform 0.3s var(--ease), box-shadow 0.3s var(--ease);
      }
      .ab-link:hover, .ab-link:focus-visible { border-color: var(--accent); transform: translateY(-2px); box-shadow: var(--sh-2); }
      .ab-link .ab-ic { grid-area: ic; }
      .ab-link-t { grid-area: t; font-weight: 700; color: var(--heading); }
      .ab-link-d { grid-area: d; font-size: 0.9rem; color: var(--text-2); }
      .ab-go { grid-area: go; color: var(--accent); font-size: 1.2rem; }
    `,
  ],
})
export class AboutPageComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);

  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly p = computed(() => this.dict().aboutPage);
  readonly arrow = computed(() => (this.locale() === 'ar' ? '←' : '→'));

  private readonly home = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['home'] as HomePayload | null)));
  private readonly items = computed(() => this.home()?.aboutItems);
  readonly goals = computed(() => this.items()?.goal ?? []);
  readonly missions = computed(() => this.items()?.mission ?? []);
  readonly values = computed(() => this.items()?.value ?? []);
  /** The headline vision statement; the full list is on /about/vision. Absent from an API before 022. */
  readonly vision = computed(() => this.items()?.vision?.[0] ?? null);
  readonly stats = computed(() => (this.home()?.stats ?? []).slice(0, 4));
  readonly lede = computed(() => this.home()?.settings.tagline?.trim() || this.p().lede);
  readonly isEmpty = computed(() => !this.vision() && !this.goals().length && !this.missions().length && !this.values().length);

  readonly explore = computed(() => {
    const p = this.p();
    return [
      { key: 'vision' as const, path: ['about', 'vision'], icon: 'globe' as IconName, desc: p.visionL },
      { key: 'org' as const, path: ['about', 'org-structure'], icon: 'users' as IconName, desc: p.orgL },
      { key: 'licences' as const, path: ['governance', 'licensing'], icon: 'shield' as IconName, desc: p.licL },
    ];
  });

  constructor() {
    effect(() => {
      const dict = this.dict();
      const locale = this.locale();
      const lede = this.lede();
      untracked(() => this.seo.set({ title: `${dict.aboutMenu.about} — ${dict.short}`, description: lede, path: '/about', locale }));
    });
  }

  pad(n: number): string {
    return n < 10 ? `0${n}` : String(n);
  }

  /** The item's own icon (the dashboard's icon set) or a rotating default. */
  iconFor(item: AboutItem, index: number): IconName {
    return item.icon && ICON_NAMES.has(item.icon as IconName) ? (item.icon as IconName) : VALUE_ICONS[index % VALUE_ICONS.length];
  }
}
