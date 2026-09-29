import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { messageFor } from '../../core/error-messages';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { targetFor } from '../../core/nav-data';
import type { HomePayload, Language } from '../../core/api-types.public';

@Component({
  selector: 'app-gate',
  imports: [EmptyStateComponent, RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <h1>{{ settings()?.gateTitle || dict().gatePage.pick }}</h1>
        @if (settings()?.gateLede; as lede) {
          <p class="lede">{{ lede }}</p>
        }
      </div>
    </div>
    <div class="wrap wrap-pad">
      @if (loadError()) {
        <app-empty-state [title]="loadError()!" />
      }
      <div class="gate">
        <!-- docs/42 §5, same rule as the home strip: a language with library
             items opens its library (filtered); one without keeps the old
             behaviour — its external site, or a disabled card. With both, the
             external site is a separate small link under the card, never an
             <a> nested inside the card's own <a>. -->
        @for (lang of languages(); track lang.code) {
          @if (target(lang); as t) {
            @if (lang.url) {
              <div class="gate-cell">
                <a [routerLink]="['/', locale(), 'library', t]" [queryParams]="{ itemLang: lang.code }" [attr.dir]="lang.direction">
                  <span class="nat">{{ lang.nativeName }}</span>
                  <span class="en">{{ lang.name }}</span>
                  <span class="go">{{ dict().gatePage.library }} →</span>
                </a>
                <a class="gate-visit" [href]="lang.url">{{ dict().gatePage.visit }} <app-icon class="ico" name="external" /></a>
              </div>
            } @else {
              <a [routerLink]="['/', locale(), 'library', t]" [queryParams]="{ itemLang: lang.code }" [attr.dir]="lang.direction">
                <span class="nat">{{ lang.nativeName }}</span>
                <span class="en">{{ lang.name }}</span>
                <span class="go">{{ dict().gatePage.library }} →</span>
              </a>
            }
          } @else if (lang.url) {
            <a [href]="lang.url" [attr.dir]="lang.direction">
              <span class="nat">{{ lang.nativeName }}</span>
              <span class="en">{{ lang.name }}</span>
              <span class="go">{{ dict().gatePage.go }} →</span>
            </a>
          } @else {
            <button type="button" disabled [attr.dir]="lang.direction">
              <span class="nat">{{ lang.nativeName }}</span>
              <span class="en">{{ lang.name }}</span>
            </button>
          }
        }
      </div>
    </div>
  `,
})
export class GateComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly target = targetFor;
  readonly loadError = signal<string | null>(null);
  // A bare `toSignal(..., {initialValue: []})` reads as a safe fallback but
  // isn't one (plan W0-2): a signal built from an errored observable throws
  // when read, and an empty `initialValue` array otherwise renders as a
  // silent empty grid with no indication anything went wrong.
  readonly languages = toSignal(
    this.api.get<Language[]>('/languages').pipe(
      catchError(() => {
        this.loadError.set(messageFor(undefined, this.localeSvc.locale()));
        return of([] as Language[]);
      }),
    ),
    { initialValue: [] as Language[] },
  );

  // FR-N-01 (plan W1-4): `SiteSettings.gateTitle`/`gateLede` are on the
  // wire and were read nowhere — this page showed a hardcoded dictionary
  // string and no lede at all. There is no standalone `/settings`
  // endpoint, only `/home`'s `settings` field. Resolved once per shell
  // activation now, not fetched here (plan W2-3) — `ActivatedRoute.data`
  // inherits the `:lang` route's resolved `home` value because of
  // `paramsInheritanceStrategy: 'always'` (app.config.ts).
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly settings = computed(() => this.home()?.settings);

  constructor() {
    // In an effect, not the constructor body, so SEO refreshes once the
    // settings resource resolves instead of only ever using the dictionary
    // fallback that was available synchronously at construction time.
    effect(() => {
      const dict = this.dict();
      const locale = this.localeSvc.locale();
      const settings = this.settings();
      untracked(() => {
        this.seo.set({
          title: settings?.gateTitle || dict.gatePage.pick,
          description: settings?.gateLede || dict.gatePage.pick,
          path: '/gate',
          locale,
        });
      });
    });
  }
}
