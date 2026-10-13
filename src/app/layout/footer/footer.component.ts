import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ABOUT_NAV, targetFor, type GovSlug } from '../../core/nav-data';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { LogoComponent } from '../../shared/ui/logo/logo.component';
import { FooterChannelsComponent } from './footer-channels.component';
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

/** The governance pages the footer links to: the most visited, not all of them. */
export const FOOTER_GOV: readonly GovSlug[] = ['board-members', 'general-assembly', 'financial-reports', 'licensing'];

/** Phone width: the footer's link sections become an accordion. */
export const FOOTER_COMPACT_QUERY = '(max-width: 599.98px)';

/** `/ar/donate`, `/en/donate?x`, … — the donate page in any locale. */
export function isDonatePath(url: string): boolean {
  return /^\/[a-z]{2}\/donate(?:[/?#]|$)/.test(url);
}

@Component({
  selector: 'app-footer',
  imports: [RouterLink, IconComponent, LogoComponent, FooterChannelsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer>
      <!-- W5 (footer A): the donate band. Not on /donate itself, where a call
           to donate would only repeat the page. -->
      @if (!onDonatePage()) {
        <div class="foot-cta">
          <div class="wrap foot-cta-in">
            <div>
              <h3>{{ dict().footer.ctaT }}</h3>
              <p>{{ dict().footer.ctaP }}</p>
            </div>
            <div class="foot-cta-acts">
              <a class="foot-btn pri" [routerLink]="['/', locale(), 'donate']"><app-icon name="heart" aria-hidden="true" />{{ dict().footer.ctaDonate }}</a>
              <a class="foot-btn sec" [routerLink]="['/', locale(), 'gate']"><app-icon name="globe" aria-hidden="true" />{{ dict().nav.gate }}</a>
            </div>
          </div>
        </div>
      }
      <div class="wrap foot-in">
        <div class="foot-grid">
          <div class="foot-col foot-about">
            <div class="foot-logo"><app-logo variant="mono" /></div>
            <p>{{ dict().footer.about }}</p>
            <!-- Doc 50 §5: server-rendered as usual; its code (with the icon
                 set) hydrates from a lazy chunk once the browser is idle. -->
            @defer (on idle; hydrate on idle) {
              <app-footer-channels part="social" [social]="socialChannels()" />
            }
          </div>
          <!-- Main pages only; every page is in the header menu. On a phone each
               section is an accordion (compact()); on wider screens, on the
               server and without JS every section is open. -->
          <details class="foot-col foot-sec" [attr.open]="compact() ? null : ''" (toggle)="keepOpen($event)">
            <summary [attr.tabindex]="compact() ? null : -1" (click)="lockWide($event)"><h4>{{ dict().footer.quick }}</h4></summary>
            <div class="foot-links">
              <a [routerLink]="['/', locale(), ...aboutLink.path]" [fragment]="aboutLink.fragment">{{ dict().aboutMenu.about }}</a>
              <!-- No library hub page: the library opens on its videos. -->
              <a [routerLink]="['/', locale(), 'library', 'videos']">{{ dict().nav.library }}</a>
              <a [routerLink]="['/', locale(), 'news']">{{ dict().nav.news }}</a>
              <a [routerLink]="['/', locale(), 'partners']">{{ dict().nav.partners }}</a>
              <a [routerLink]="['/', locale(), 'beneficiaries']">{{ dict().nav.beneficiaries }}</a>
            </div>
          </details>
          <details class="foot-col foot-sec" [attr.open]="compact() ? null : ''" (toggle)="keepOpen($event)">
            <summary [attr.tabindex]="compact() ? null : -1" (click)="lockWide($event)"><h4>{{ dict().footer.gov }}</h4></summary>
            <div class="foot-links">
              @for (slug of govPages; track slug) {
                <a [routerLink]="['/', locale(), 'governance', slug]">{{ dict().gov[slug] }}</a>
              }
            </div>
          </details>
          <details class="foot-col foot-sec" [attr.open]="compact() ? null : ''" (toggle)="keepOpen($event)">
            <summary [attr.tabindex]="compact() ? null : -1" (click)="lockWide($event)"><h4>{{ dict().footer.contactT }}</h4></summary>
            <div class="foot-links">
              @defer (on idle; hydrate on idle) {
                <app-footer-channels part="contacts" [contacts]="nonSocialChannels()" />
              }
            </div>
          </details>
        </div>
        <div class="foot-bottom">
          <span>{{ dict().footer.rights }} © {{ currentYear }}</span>
          @if (settings()?.licenceNo; as lic) {
            <!-- Doc 46 F1: the licence number leads to the licences page. -->
            <a [routerLink]="['/', locale(), 'governance', 'licensing']">{{ dict().govPage.licNo }}: <bdi dir="ltr">{{ lic }}</bdi></a>
          }
          @if (languages().length) {
            <div class="foot-langs">
              <span class="foot-langs-t">{{ dict().footer.langsT }}</span>
              @for (lang of languages(); track lang.id) {
                <!-- Same target as the home language strip (targetFor). -->
                @if (target(lang); as t) {
                  <a [routerLink]="['/', locale(), 'library', t]" [queryParams]="{ itemLang: lang.code }" [attr.dir]="lang.direction">{{ lang.name }}</a>
                } @else {
                  <span class="foot-lang-soon" [attr.dir]="lang.direction">{{ lang.name }}</span>
                }
              }
            </div>
          }
          <span class="foot-sp"></span>
          <!-- A button, not href="#…": with <base href="/"> a fragment-only
               link resolves to "/" (see shell.component.ts skipToMain). -->
          <button type="button" class="foot-top" (click)="toTop()"><span aria-hidden="true">↑</span> {{ dict().footer.toTop }}</button>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);

  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  readonly target = targetFor;
  readonly aboutLink = ABOUT_NAV[0];
  /** The footer lists main pages only; the header menu has every governance page. */
  readonly govPages = FOOTER_GOV;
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
  // W5: at most four lines in the contact column.
  readonly nonSocialChannels = computed(() => dedupeChannels((this.home()?.channels ?? []).filter((c) => c.type !== 'social')).slice(0, 4));
  /** W5: the languages row — every published language, from the same /home payload. */
  readonly languages = computed(() => this.home()?.languages ?? []);

  /** W5: no donate band on the donate page itself (any locale). */
  readonly onDonatePage = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => isDonatePath(e.urlAfterRedirects)),
    ),
    { initialValue: isDonatePath(this.router.url) },
  );

  /**
   * Phone width, known only in the browser. False on the server, so the
   * prerendered footer has every section open and works without JS.
   */
  readonly compact = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const mq = this.document.defaultView?.matchMedia?.(FOOTER_COMPACT_QUERY);
      if (!mq) return;
      this.compact.set(mq.matches);
      const onChange = (e: MediaQueryListEvent) => this.compact.set(e.matches);
      mq.addEventListener('change', onChange);
      destroyRef.onDestroy(() => mq.removeEventListener('change', onChange));
    });
  }

  /** On wider screens a section is not an accordion: its heading does nothing. */
  lockWide(event: Event): void {
    if (!this.compact()) event.preventDefault();
  }

  /** Belt and braces for lockWide: re-open a wide-screen section that closed anyway. */
  keepOpen(event: Event): void {
    const details = event.target as HTMLDetailsElement;
    if (!this.compact() && !details.open) details.open = true;
  }

  /** «أعلى الصفحة»: back to the top, and focus to the main content for keyboard and screen-reader users. */
  toTop(): void {
    const win = this.document.defaultView;
    if (!win) return;
    const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    win.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    this.document.getElementById('main')?.focus({ preventScroll: true });
  }

}
