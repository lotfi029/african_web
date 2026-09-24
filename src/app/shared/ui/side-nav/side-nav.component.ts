import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { IconComponent, type IconName } from '../icon/icon.component';

export interface SideNavEntry {
  routerLink: unknown[];
  label: string;
  count?: number;
  group?: string;
  /** Admin nav only (plan P3) — the public library/governance pages that
   * also render this component never set it, so `@if` below is a no-op
   * for them. */
  icon?: IconName;
}

/** Ports 05-core.js's `.sidenav` — used by both the library and governance pages. */
@Component({
  selector: 'app-side-nav',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="sidenav" [attr.aria-label]="ariaLabel()">
      @for (entry of entries(); track entry.label) {
        @if (entry.group) {
          <div class="grp">{{ entry.group }}</div>
        }
        <a [routerLink]="entry.routerLink" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: false }">
          @if (entry.icon) {
            <app-icon class="ico" [name]="entry.icon" />
          }
          {{ entry.label }}
          @if (entry.count !== undefined) {
            <span class="n">{{ entry.count }}</span>
          }
        </a>
      }
    </nav>
  `,
})
export class SideNavComponent {
  readonly entries = input.required<SideNavEntry[]>();
  readonly ariaLabel = input<string>('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // Below 900px the public pages render this nav as one horizontally
    // scrolling row of chips (components.css). Without this, landing on
    // e.g. "Policies" — the 7th of 8 governance chips — shows the first
    // few chips and hides the one you're on off-screen. Browser-only by
    // construction: afterNextRender and router events never run on the
    // server.
    afterNextRender(() => this.revealActive());
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => setTimeout(() => this.revealActive()));
  }

  /** Centres the active chip, horizontally only — never scrolls the page. */
  private revealActive(): void {
    const nav = this.host.nativeElement.querySelector<HTMLElement>('.sidenav');
    if (!nav || getComputedStyle(nav).flexDirection !== 'row') return;
    const active = nav.querySelector<HTMLElement>('a.on');
    if (!active) return;
    const navBox = nav.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    // scrollBy works in physical pixels, so this is correct in RTL and LTR
    // alike (scrollLeft's sign convention differs between the two).
    nav.scrollBy({ left: box.left + box.width / 2 - (navBox.left + navBox.width / 2), behavior: 'instant' as ScrollBehavior });
  }
}
