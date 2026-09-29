import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { IconComponent, type IconName } from '../icon/icon.component';

export interface SideNavEntry {
  routerLink: unknown[];
  label: string;
  count?: number;
  group?: string;
  /** Stable, locale-independent id behind `group` (an `admin.groups` key,
   * e.g. 'home'/'library' — never the localized label). Read only when
   * `collapsible` is set (admin only, plan C2): persisting open/closed
   * state under the localized label would reset every group to closed
   * the moment a visitor switched between ar/en. Public callers (the
   * library/governance pages) never set this. */
  groupKey?: string;
  /** Admin nav only (plan P3) — the public library/governance pages that
   * also render this component never set it, so `@if` below is a no-op
   * for them. */
  icon?: IconName;
  /** docs/42 §5: the library passes 'preserve' so switching type keeps the
   * `?itemLang=` filter. Unset everywhere else — plain links, as before. */
  queryParamsHandling?: 'merge' | 'preserve';
}

interface Section {
  key: string;
  label: string | null;
  entries: SideNavEntry[];
}

/** Rebuilds full groups from the flat `entries` list, where `group` (a
 * label) marks only the first entry of each new group — the shape both
 * `buildAdminNav` and the plain public callers already produce. */
export function sectionsFrom(entries: SideNavEntry[]): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  for (const entry of entries) {
    if (entry.group || !current) {
      current = { key: entry.groupKey ?? entry.group ?? `_${sections.length}`, label: entry.group ?? null, entries: [] };
      sections.push(current);
    }
    current.entries.push(entry);
  }
  return sections;
}

/**
 * Ports 05-core.js's `.sidenav` — used by the public library/governance
 * pages, and (plan C2, docs/39 P2 item 9) the admin drawer and desktop
 * column via `collapsible`/`filterable`, both opt-in and both false by
 * default. When neither is set, the `@else` branch below renders exactly
 * what this component always has — untouched, so the public pages this
 * component also serves never change.
 */
@Component({
  selector: 'app-side-nav',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './side-nav.component.css',
  template: `
    @if (collapsible() || filterable()) {
      <nav class="sidenav sidenav-adm" [attr.aria-label]="ariaLabel()">
        @if (filterable()) {
          <div class="sidenav-filter">
            <input
              type="search"
              class="sidenav-filter-input"
              [attr.aria-label]="dict().admin.navFilter"
              [placeholder]="dict().admin.navFilter"
              [value]="filterQuery()"
              (input)="filterQuery.set($any($event.target).value)"
              (keydown.escape)="filterQuery.set('')"
            />
          </div>
        }
        @for (section of filteredSections(); track section.key) {
          @if (section.label && collapsible()) {
            <button type="button" class="sidenav-grp-btn" [attr.aria-expanded]="isOpen(section.key)" (click)="toggleGroup(section.key)">
              {{ section.label }}
              <span class="car" aria-hidden="true"></span>
            </button>
          } @else if (section.label) {
            <div class="grp">{{ section.label }}</div>
          }
          @if (isOpen(section.key)) {
            @for (entry of section.entries; track entry.label) {
              <a [routerLink]="entry.routerLink" [queryParamsHandling]="entry.queryParamsHandling ?? null" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: false }">
                @if (entry.icon) {
                  <app-icon class="ico" [name]="entry.icon" />
                }
                {{ entry.label }}
                @if (entry.count !== undefined) {
                  <span class="n">{{ entry.count }}</span>
                }
              </a>
            }
          }
        }
      </nav>
    } @else {
      <nav class="sidenav" [attr.aria-label]="ariaLabel()">
        @for (entry of entries(); track entry.label) {
          @if (entry.group) {
            <div class="grp">{{ entry.group }}</div>
          }
          <a [routerLink]="entry.routerLink" [queryParamsHandling]="entry.queryParamsHandling ?? null" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: false }">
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
    }
  `,
})
export class SideNavComponent {
  readonly entries = input.required<SideNavEntry[]>();
  readonly ariaLabel = input<string>('');
  readonly collapsible = input(false);
  readonly filterable = input(false);
  /** localStorage key for persisted open/closed groups — required to
   * actually persist (no key, no read/write), never a hardcoded default:
   * two different `collapsible` call sites sharing one key would fight
   * over the same stored state. */
  readonly storageKey = input('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly localeSvc = inject(LocaleService);
  readonly dict = this.localeSvc.dict;

  readonly filterQuery = signal('');
  private readonly openGroups = signal<ReadonlySet<string>>(new Set());
  private storageLoaded = false;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly sections = computed(() => sectionsFrom(this.entries()));

  readonly filteredSections = computed(() => {
    const query = this.filterQuery().trim().toLowerCase();
    if (!query) return this.sections();
    // Empty groups hide while filtering, rather than showing a heading
    // with nothing under it.
    return this.sections()
      .map((s) => ({ ...s, entries: s.entries.filter((e) => e.label.toLowerCase().includes(query)) }))
      .filter((s) => s.entries.length > 0);
  });

  /** Which section holds the currently active route, so it can be opened
   * when you arrive in it (the constructor's effect). The longest matching link wins, not
   * the first — same rule admin-shell.component.ts's own `currentLabel`
   * uses, and for the same reason: with `exact:false`, an entry like
   * Overview's own `/admin` prefix-matches every other admin route too
   * (`/admin/news`.startsWith('/admin/')), so a naive first-match would
   * always resolve to Overview's own (ungrouped) section instead of the
   * one actually containing the current screen. */
  readonly activeSectionKey = computed<string | null>(() => {
    const path = this.url().split(/[?#]/)[0];
    let best: { key: string; len: number } | null = null;
    for (const section of this.sections()) {
      for (const entry of section.entries) {
        const link = (entry.routerLink as string[]).join('/').replace(/\/+/g, '/');
        if ((path === link || path.startsWith(link + '/')) && (!best || link.length > best.len)) {
          best = { key: section.key, len: link.length };
        }
      }
    }
    return best?.key ?? null;
  });

  constructor() {
    // Below 900px the public pages render this nav as one horizontally
    // scrolling row of chips (components.css). Without this, landing on
    // e.g. "Policies" — the 7th of 8 governance chips — shows the first
    // few chips and hides the one you're on off-screen. Browser-only by
    // construction: afterNextRender and router events never run on the
    // server.
    afterNextRender(() => this.revealActive());
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => setTimeout(() => this.revealActive()));

    // C2: the persisted open/closed set can only be read once `collapsible`
    // and `storageKey` are actually bound — signal inputs aren't
    // guaranteed set yet inside the constructor body itself, so this loads
    // on this effect's first real run instead, guarded to run only once.
    effect(() => {
      if (this.storageLoaded || !this.collapsible()) return;
      this.storageLoaded = true;
      const key = this.storageKey();
      if (!key) return;
      try {
        const raw = localStorage.getItem(key);
        // Merged, not replaced: the effect below may already have opened the
        // group holding the current screen, and replacing the set here would
        // make it flash closed on load.
        const stored: unknown = raw ? JSON.parse(raw) : [];
        if (Array.isArray(stored)) {
          untracked(() => this.openGroups.update((current) => new Set([...stored.filter((k) => typeof k === 'string'), ...current])));
        }
      } catch {
        // Private browsing, or a corrupted value — start with only the
        // active group open rather than failing to render the nav at all.
      }
    });

    // docs/42 §1a: open the group holding the current screen when you arrive
    // in it — once per change of active group, not on every render. After
    // that the user's own toggle wins. `isOpen` used to OR in the active
    // group permanently, so clicking that group's header flipped the stored
    // state but the group never closed: the click looked dead.
    effect(() => {
      const key = this.activeSectionKey();
      if (!key || !this.collapsible()) return;
      untracked(() => this.openGroups.update((current) => (current.has(key) ? current : new Set(current).add(key))));
    });
  }

  isOpen(key: string): boolean {
    if (!this.collapsible()) return true;
    if (this.filterQuery().trim()) return true; // every group expands while filtering
    return this.openGroups().has(key);
  }

  toggleGroup(key: string): void {
    this.openGroups.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    this.persist();
  }

  private persist(): void {
    const key = this.storageKey();
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify([...this.openGroups()]));
    } catch {
      // Private browsing — state just won't survive a reload, not fatal.
    }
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
