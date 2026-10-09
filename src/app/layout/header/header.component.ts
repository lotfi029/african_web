import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, PLATFORM_ID, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { LocaleService, dirFor } from '../../core/locale.service';
import { LIBRARY_TYPES, GOVERNANCE_PAGES, MAIN_NAV, STORE_PATH, type MainNavEntry } from '../../core/nav-data';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { LogoComponent } from '../../shared/ui/logo/logo.component';
import { ThemeToggleComponent } from '../../shared/ui/theme-toggle/theme-toggle.component';

type DropdownName = 'library' | 'governance';

/** `/ar/library/audios?x` → `library`; anything outside the two dropdown sections → null. */
export function sectionOf(url: string): DropdownName | null {
  const seg = url.split(/[?#]/)[0].split('/')[2];
  return seg === 'library' || seg === 'governance' ? seg : null;
}

@Component({
  selector: 'app-header',
  imports: [CommonModule, RouterLink, RouterLinkActive, LogoComponent, ThemeToggleComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="hdr" [class.scrolled]="scrolled()">
      <div class="wrap">
        <a [routerLink]="['/', locale()]" class="logo-link">
          <app-logo />
        </a>
        <nav class="nav" aria-label="Main">
          <!-- Doc 50 §7.1: one array (MAIN_NAV) drives this and the phone panel. -->
          @for (item of mainNav; track item.key) {
            @if (asLink(item); as l) {
              @if (l.active) {
                <a [routerLink]="linkFor(l)" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: l.active === 'exact' }">{{ dict().nav[l.key] }}</a>
              } @else {
                <a [routerLink]="linkFor(l)" [fragment]="l.fragment">{{ dict().nav[l.key] }}</a>
              }
            } @else if (item.key === 'library') {
              <div class="dd" [class.open]="openDropdown() === 'library'">
                <button
                  [class.on]="section() === 'library'"
                  type="button"
                  [attr.aria-expanded]="openDropdown() === 'library'"
                  aria-haspopup="true"
                  aria-controls="dd-library-menu"
                  (click)="toggleDropdown('library', $event)"
                  (keydown)="onTriggerKeydown('library', $event)"
                >
                  {{ dict().nav.library }}<i class="car"></i>
                </button>
                <div class="menu" id="dd-library-menu" (keydown)="onMenuKeydown($event)" (click)="closeDropdown()">
                  @for (type of libraryTypes; track type) {
                    <a [routerLink]="['/', locale(), 'library', type]">{{ dict().lib[type] }}</a>
                  }
                </div>
              </div>
            } @else {
              <div class="dd" [class.open]="openDropdown() === 'governance'">
                <button
                  [class.on]="section() === 'governance'"
                  type="button"
                  [attr.aria-expanded]="openDropdown() === 'governance'"
                  aria-haspopup="true"
                  aria-controls="dd-governance-menu"
                  (click)="toggleDropdown('governance', $event)"
                  (keydown)="onTriggerKeydown('governance', $event)"
                >
                  {{ dict().nav.governance }}<i class="car"></i>
                </button>
                <div class="menu" id="dd-governance-menu" (keydown)="onMenuKeydown($event)" (click)="closeDropdown()">
                  <div class="grp">{{ dict().govGroups.members }}</div>
                  <a [routerLink]="['/', locale(), 'governance', 'assembly-members']">{{ dict().gov['assembly-members'] }}</a>
                  <a [routerLink]="['/', locale(), 'governance', 'board-members']">{{ dict().gov['board-members'] }}</a>
                  <div class="grp">{{ dict().govGroups.meetings }}</div>
                  <a [routerLink]="['/', locale(), 'governance', 'assembly-meetings']">{{ dict().gov['assembly-meetings'] }}</a>
                  <a [routerLink]="['/', locale(), 'governance', 'board-meetings']">{{ dict().gov['board-meetings'] }}</a>
                  <div class="grp">{{ dict().govGroups.docs }}</div>
                  <a [routerLink]="['/', locale(), 'governance', 'plans']">{{ dict().gov.plans }}</a>
                  <a [routerLink]="['/', locale(), 'governance', 'reports']">{{ dict().gov.reports }}</a>
                  <a [routerLink]="['/', locale(), 'governance', 'policies']">{{ dict().gov.policies }}</a>
                  <a [routerLink]="['/', locale(), 'governance', 'governance']">{{ dict().gov.governance }}</a>
                  <!-- Doc 46 F1. -->
                  <a [routerLink]="['/', locale(), 'governance', 'licensing']">{{ dict().gov.licensing }}</a>
                </div>
              </div>
            }
          }
        </nav>
        <div class="acts">
          <!-- docs/42 §4.4: the theme toggle, next to EN/عربي. -->
          <app-theme-toggle />
          <button class="lang" type="button" (click)="switchLocale()">{{ locale() === 'ar' ? 'EN' : 'عربي' }}</button>
          <!-- Doc 50 §7.2: next to the language button; text from 1280, icon-only (with aria-label) below. -->
          <a class="btn btn-ghost sm store-btn" [routerLink]="['/', locale(), storePath]" routerLinkActive="on" [attr.aria-label]="dict().nav.store">
            <app-icon name="bag" aria-hidden="true" /><span class="lbl">{{ dict().nav.store }}</span>
          </a>
          <button
            #burger
            class="burger"
            type="button"
            [class.open]="mobileOpen()"
            [attr.aria-label]="mobileOpen() ? dict().close : dict().nav.menu"
            [attr.aria-expanded]="mobileOpen()"
            aria-controls="mobile-nav"
            (click)="toggleMobile()"
          >
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>
    </header>
    <!--
      Phone/tablet menu (<1000px). A fixed panel under the header rather
      than a block in normal flow: the old version pushed the whole page
      down by ~1,000px and left the page scrollable behind it. Library and
      governance are collapsible <details> groups so the first screen shows
      five top-level choices instead of sixteen links. Any link click
      closes it (onMobileNavClick), as does every NavigationEnd, Escape,
      and the burger itself; the body is scroll-locked while it's open.
    -->
    <div class="mnav" id="mobile-nav" [class.open]="mobileOpen()" [attr.aria-hidden]="!mobileOpen()" (click)="onMobileNavClick($event)">
      <nav [attr.aria-label]="dict().nav.menu">
        @for (item of mainNav; track item.key) {
          @if (asLink(item); as l) {
            <a [routerLink]="linkFor(l)" [fragment]="l.fragment">{{ dict().nav[l.key] }}</a>
          } @else if (item.key === 'library') {
            <details class="mgrp">
              <summary>{{ dict().nav.library }}<i class="car" aria-hidden="true"></i></summary>
              <div class="inner">
                @for (type of libraryTypes; track type) {
                  <a [routerLink]="['/', locale(), 'library', type]">{{ dict().lib[type] }}</a>
                }
              </div>
            </details>
          } @else {
            <details class="mgrp">
              <summary>{{ dict().nav.governance }}<i class="car" aria-hidden="true"></i></summary>
              <div class="inner">
                <div class="sub">{{ dict().govGroups.members }}</div>
                <a [routerLink]="['/', locale(), 'governance', 'assembly-members']">{{ dict().gov['assembly-members'] }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'board-members']">{{ dict().gov['board-members'] }}</a>
                <div class="sub">{{ dict().govGroups.meetings }}</div>
                <a [routerLink]="['/', locale(), 'governance', 'assembly-meetings']">{{ dict().gov['assembly-meetings'] }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'board-meetings']">{{ dict().gov['board-meetings'] }}</a>
                <div class="sub">{{ dict().govGroups.docs }}</div>
                <a [routerLink]="['/', locale(), 'governance', 'plans']">{{ dict().gov.plans }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'reports']">{{ dict().gov.reports }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'policies']">{{ dict().gov.policies }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'governance']">{{ dict().gov.governance }}</a>
                <a [routerLink]="['/', locale(), 'governance', 'licensing']">{{ dict().gov.licensing }}</a>
              </div>
            </details>
          }
        }
        <a [routerLink]="['/', locale(), 'donate']">{{ dict().nav.donate }}</a>
        <a class="mnav-store" [routerLink]="['/', locale(), storePath]">{{ dict().nav.store }}<app-icon name="bag" aria-hidden="true" /></a>
        <a class="mnav-cta" [routerLink]="['/', locale(), 'gate']">{{ dict().nav.gate }}</a>
        <app-theme-toggle class="mnav-thm" variant="row" />
      </nav>
    </div>
  `,
})
export class HeaderComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly document = inject(DOCUMENT);

  readonly libraryTypes = LIBRARY_TYPES;
  readonly mainNav = MAIN_NAV;
  readonly storePath = STORE_PATH;
  readonly governancePages = GOVERNANCE_PAGES;
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly mobileOpen = signal(false);
  readonly scrolled = signal(false);
  private readonly burger = viewChild<ElementRef<HTMLButtonElement>>('burger');
  // The dropdown section the current URL is in, for its trigger's active
  // state — a <button> can't carry routerLinkActive.
  readonly section = signal<DropdownName | null>(null);

  asLink(item: MainNavEntry): Extract<MainNavEntry, { kind: 'link' }> | null {
    return item.kind === 'link' ? item : null;
  }

  linkFor(item: Extract<MainNavEntry, { kind: 'link' }>): string[] {
    return ['/', this.locale(), ...item.path];
  }

  constructor() {
    const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

    // Close the phone menu after every completed navigation — including
    // fragment-only ones (#about, #contact) — so it never stays open over
    // the page the visitor just asked for.
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        this.mobileOpen.set(false);
        this.section.set(sectionOf(e.urlAfterRedirects));
      });

    // Scroll-lock the page behind the open menu. The CSS side
    // (components.css, `body.nav-open`) only applies below 1000px, so a
    // viewport that grows past the breakpoint while the menu is open is
    // never left unscrollable.
    effect(() => {
      const open = this.mobileOpen();
      if (isBrowser) this.document.body.classList.toggle('nav-open', open);
    });
  }

  toggleMobile(): void {
    this.mobileOpen.set(!this.mobileOpen());
  }

  // One handler for every link in the panel instead of a (click) on each:
  // also covers re-clicking the page you're already on, which fires no
  // NavigationEnd and would otherwise leave the menu open.
  onMobileNavClick(event: Event): void {
    if ((event.target as HTMLElement | null)?.closest('a')) this.mobileOpen.set(false);
  }

  // Keyboard/screen-reader access to the two nav dropdowns (plan M8/D1):
  // they previously opened only on CSS :hover/:focus-within, with no
  // aria-expanded, no Escape, no arrow-key navigation, and no way to open
  // one at all on a touch device (no :hover). One signal, not one per
  // dropdown, since only one is ever meant to be open at a time.
  readonly openDropdown = signal<DropdownName | null>(null);
  private openDropdownTrigger: HTMLElement | null = null;

  toggleDropdown(name: DropdownName, event: Event): void {
    // Stops the click from also reaching onDocumentClick below, which
    // would otherwise close the dropdown in the same tick it just opened.
    event.stopPropagation();
    const trigger = event.currentTarget as HTMLElement;
    if (this.openDropdown() === name) {
      this.closeDropdown();
    } else {
      this.openDropdown.set(name);
      this.openDropdownTrigger = trigger;
    }
  }

  closeDropdown(restoreFocus = false): void {
    if (restoreFocus) this.openDropdownTrigger?.focus();
    this.openDropdown.set(null);
    this.openDropdownTrigger = null;
  }

  // Any click that reaches `document` without being stopped by
  // toggleDropdown's stopPropagation() above happened outside the open
  // dropdown — close it, matching standard dropdown-menu behaviour.
  @HostListener('document:click')
  onDocumentClick(): void {
    this.closeDropdown();
  }

  @HostListener('document:keydown.escape')
  onDocumentEscape(): void {
    if (this.openDropdown()) this.closeDropdown(true);
    if (this.mobileOpen()) {
      this.mobileOpen.set(false);
      this.burger()?.nativeElement.focus();
    }
  }

  // ArrowDown on a closed trigger opens its menu and moves focus straight
  // to the first item, rather than requiring a separate Tab press.
  onTriggerKeydown(name: DropdownName, event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' || this.openDropdown() === name) return;
    event.preventDefault();
    event.stopPropagation();
    this.openDropdown.set(name);
    this.openDropdownTrigger = event.currentTarget as HTMLElement;
    queueMicrotask(() => this.firstMenuLink(name)?.focus());
  }

  // ArrowUp/ArrowDown moves between links within an open menu, wrapping
  // at either end — the one interaction pattern a plain Tab sequence
  // doesn't give a screen-reader or keyboard-only visitor for free.
  onMenuKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const menu = event.currentTarget as HTMLElement;
    const links = Array.from(menu.querySelectorAll<HTMLElement>('a'));
    if (!links.length) return;
    const current = links.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? (current + 1) % links.length : (current - 1 + links.length) % links.length;
    links[next].focus();
  }

  private firstMenuLink(name: DropdownName): HTMLElement | null {
    return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`#dd-${name}-menu a`);
  }

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolled.set((typeof window !== 'undefined' ? window.scrollY : 0) > 8);
  }

  // FR-G-04 (plan W4-4): only rewrote `pathname`, so a language switch from
  // e.g. `/ar/library/audios?lang=ha#player` landed on
  // `/en/library/audios` — the query string and fragment silently dropped.
  // Now carries both across. Deliberately still a full reload, not a
  // client-side router.navigate(): `?lang=` is threaded onto every API
  // request by core/interceptors/locale.interceptor.ts, and most of this
  // app's data (toSignal(this.api.get(...)) all over gate/library/
  // governance) is fetched once at construction rather than reactively —
  // a client-side navigation would leave that already-fetched content
  // stuck in the old locale, which is a worse bug than the reload this
  // replaces. A hard reload correctly re-bootstraps everything in the new
  // locale from scratch.
  switchLocale(): void {
    if (typeof window === 'undefined') return;
    const next = this.locale() === 'ar' ? 'en' : 'ar';
    const { pathname, search, hash } = window.location;

    // Plan P2.2: this header is also rendered above `/admin/*` (no `:lang`
    // route segment there — see admin-shell.component.ts), where the
    // `/^\/(ar|en)/` rewrite below can't match anything. Reassigning
    // `location.href` to the *same* URL in that case would silently
    // reset `LocaleService` to its 'ar' default on reload and discard the
    // admin SPA's state, so flip in place instead — mirroring what
    // `AdminShellComponent` used to do with its own topbar toggle before
    // this header replaced it.
    if (!/^\/(ar|en)(\/|$)/.test(pathname)) {
      this.localeSvc.set(next);
      this.document.documentElement.lang = next;
      this.document.documentElement.dir = dirFor(next);
      return;
    }

    window.location.href = `${pathname.replace(/^\/(ar|en)/, `/${next}`)}${search}${hash}`;
  }
}
