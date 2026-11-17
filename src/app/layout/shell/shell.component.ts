import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, PLATFORM_ID, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { FooterComponent } from '../footer/footer.component';
import { MiniPlayerComponent } from '../mini-player/mini-player.component';
import { LibraryPlayerService } from '../../core/library-player.service';
import { LocaleService, dirFor, normalizeLocale } from '../../core/locale.service';
import { PageLoadingService } from '../../core/page-loading.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, HeaderComponent, FooterComponent, MiniPlayerComponent],
  template: `
    <div class="route-bar" [class.on]="navigating()" aria-hidden="true"></div>
    <a class="sr" href="#main" (click)="skipToMain($event)">{{ dict().nav.skip }}</a>
    <app-header />
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
    <app-footer />
    <!-- Library redesign: outside <main> and the router outlet, so playback
         survives navigation; loaded only once something is played. -->
    @defer (when player.item()) {
      <app-mini-player />
    }
  `,
})
export class ShellComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly localeSvc = inject(LocaleService);
  private readonly destroyRef = inject(DestroyRef);

  // Only reads for the skip link's label — everything else here works off
  // `this.localeSvc` directly since this class predates any template
  // needing `dict()`.
  readonly dict = this.localeSvc.dict;
  readonly player = inject(LibraryPlayerService);

  /** A navigation (resolvers waiting on the API) or a page's own load has been pending for >150ms. */
  readonly navigating = signal(false);

  constructor() {
    // Applied synchronously during construction so it lands in the
    // server-rendered HTML on first paint, not after hydration (Trap 2).
    this.apply(this.route.snapshot.paramMap.get('lang'));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.apply(params.get('lang'));
    });

    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let routing = false;
    let pageBusy = false;
    // One 150 ms delay for both kinds of wait, so a fast answer never flashes the bar.
    const sync = () => {
      if (routing || pageBusy) {
        timer ??= setTimeout(() => this.navigating.set(true), 150);
      } else {
        clearTimeout(timer);
        timer = undefined;
        this.navigating.set(false);
      }
    };
    inject(Router)
      .events.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        if (e instanceof NavigationStart) routing = true;
        else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) routing = false;
        else return;
        sync();
      });
    const pageLoading = inject(PageLoadingService);
    effect(() => {
      pageBusy = pageLoading.busy();
      untracked(sync);
    });
    this.destroyRef.onDestroy(() => clearTimeout(timer));
  }

  private apply(rawLang: string | null): void {
    const lang = normalizeLocale(rawLang);
    this.localeSvc.set(lang);
    this.document.documentElement.lang = lang;
    this.document.documentElement.dir = dirFor(lang);
  }

  // Not a plain `href="#main"` navigation, deliberately (found the hard
  // way — verified with a real click in a real browser, not just a code
  // read): `src/index.html` sets `<base href="/">`, and per the HTML
  // spec, a *fragment-only* href resolves against that base, not against
  // the current page. On `/en`, the browser's native default action for
  // `href="#main"` therefore targets `/#main` — a different path, not an
  // in-page jump — which hits app.routes.ts's `{path:'', redirectTo:'ar'}`
  // and silently reloads the visitor into Arabic. Handling the click
  // ourselves and calling `.focus()` directly sidesteps href resolution
  // entirely. The `href` attribute is kept for discoverability (so it
  // still reads as a link, not a button) but is not a working fallback
  // with JavaScript disabled — this whole app requires JS for routing
  // regardless, so that's consistent with everything else here, not a
  // regression specific to this link.
  skipToMain(event: Event): void {
    event.preventDefault();
    this.document.getElementById('main')?.focus();
  }
}
