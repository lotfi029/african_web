import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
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
}
