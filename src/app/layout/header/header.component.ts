import { CommonModule, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService, dirFor } from '../../core/locale.service';
import { LIBRARY_TYPES, GOVERNANCE_PAGES } from '../../core/nav-data';
import { LogoComponent } from '../../shared/ui/logo/logo.component';

type DropdownName = 'library' | 'governance';

@Component({
  selector: 'app-header',
  imports: [CommonModule, RouterLink, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="hdr" [class.scrolled]="scrolled()">
      <div class="wrap">
        <a [routerLink]="['/', locale(), '']" class="logo-link">
          <app-logo />
        </a>
        <nav class="nav" aria-label="Main">
          <a [routerLink]="['/', locale(), '']">{{ dict().nav.home }}</a>
          <div class="dd" [class.open]="openDropdown() === 'library'">
            <button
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
          <div class="dd" [class.open]="openDropdown() === 'governance'">
            <button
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
            </div>
          </div>
          <a [routerLink]="['/', locale(), '']" fragment="about">{{ dict().nav.about }}</a>
          <a [routerLink]="['/', locale(), '']" fragment="contact">{{ dict().nav.contact }}</a>
        </nav>
        <div class="acts">
          <button class="lang" type="button" (click)="switchLocale()">{{ locale() === 'ar' ? 'EN' : 'عربي' }}</button>
          <button
            class="burger"
            type="button"
            [attr.aria-label]="dict().nav.menu"
            [attr.aria-expanded]="mobileOpen()"
            aria-controls="mobile-nav"
            (click)="mobileOpen.set(!mobileOpen())"
          >
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>
    </header>
    <div class="mnav" id="mobile-nav" [class.open]="mobileOpen()">
      <a [routerLink]="['/', locale(), '']" (click)="mobileOpen.set(false)">{{ dict().nav.home }}</a>
      <div class="grp">{{ dict().nav.library }}</div>
      @for (type of libraryTypes; track type) {
        <a [routerLink]="['/', locale(), 'library', type]" (click)="mobileOpen.set(false)">{{ dict().lib[type] }}</a>
      }
      <div class="grp">{{ dict().nav.governance }}</div>
      @for (page of governancePages; track page.slug) {
        <a [routerLink]="['/', locale(), 'governance', page.slug]" (click)="mobileOpen.set(false)">{{ dict().gov[page.slug] }}</a>
      }
      <div class="grp">&nbsp;</div>
      <a [routerLink]="['/', locale(), '']" fragment="about" (click)="mobileOpen.set(false)">{{ dict().nav.about }}</a>
      <a [routerLink]="['/', locale(), '']" fragment="contact" (click)="mobileOpen.set(false)">{{ dict().nav.contact }}</a>
      <a [routerLink]="['/', locale(), 'gate']" (click)="mobileOpen.set(false)">{{ dict().nav.gate }}</a>
    </div>
  `,
})
export class HeaderComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly document = inject(DOCUMENT);

  readonly libraryTypes = LIBRARY_TYPES;
  readonly governancePages = GOVERNANCE_PAGES;
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly mobileOpen = signal(false);
  readonly scrolled = signal(false);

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
