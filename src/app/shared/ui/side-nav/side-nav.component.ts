import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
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
  /** Doc 46 D2-8: the group row's icon, set on the first entry of a group
   * (next to `group`). Admin only. */
  groupIcon?: IconName;
  /** docs/42 §5: the library passes 'preserve' so switching type keeps the
   * `?itemLang=` filter. Unset everywhere else — plain links, as before. */
  queryParamsHandling?: 'merge' | 'preserve';
  /** Doc 52 §1.3: shown indented under the entry above it (the governance
   * hub's member and meeting pages). Public side nav only. */
  indent?: boolean;
}

interface Section {
  key: string;
  label: string | null;
  icon?: IconName;
  entries: SideNavEntry[];
}

/** A label split around the filter query, for `<mark>` highlighting
 * without innerHTML. */
export interface LabelPart {
  text: string;
  hit: boolean;
}

export function splitMatch(label: string, query: string): LabelPart[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text: label, hit: false }];
  const parts: LabelPart[] = [];
  const lower = label.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, from)) {
    if (at > from) parts.push({ text: label.slice(from, at), hit: false });
    parts.push({ text: label.slice(at, at + q.length), hit: true });
    from = at + q.length;
  }
  if (from < label.length) parts.push({ text: label.slice(from), hit: false });
  return parts;
}

let nextNavId = 0;
const EXACT = { exact: true } as const;
const PREFIX = { exact: false } as const;

/** Rebuilds full groups from the flat `entries` list, where `group` (a
 * label) marks only the first entry of each new group — the shape both
 * `buildAdminNav` and the plain public callers already produce. */
export function sectionsFrom(entries: SideNavEntry[]): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  for (const entry of entries) {
    if (entry.group || !current) {
      current = { key: entry.groupKey ?? entry.group ?? `_${sections.length}`, label: entry.group ?? null, icon: entry.groupIcon, entries: [] };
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
  imports: [RouterLink, RouterLinkActive, IconComponent, NgTemplateOutlet],
  host: { '(document:keydown)': 'onDocumentKey($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './side-nav.component.css',
  template: `
    @if (collapsible() || filterable()) {
      <!-- Doc 46 D: the admin drawer/column. Search pinned on top, then one
           scroller (thin dark scrollbar, edge fades) holding group rows as
           real buttons and their indented items. -->
      <nav class="sidenav sidenav-adm" [attr.aria-label]="ariaLabel()">
        @if (filterable()) {
          <div class="sidenav-filter">
            <app-icon class="nv-search-ico" name="search" />
            <input
              #filterInput
              type="search"
              class="sidenav-filter-input"
              [attr.aria-label]="dict().admin.navFilter"
              [placeholder]="dict().admin.navFilter"
              [value]="filterQuery()"
              (input)="filterQuery.set($any($event.target).value)"
              (keydown.escape)="onFilterEscape($event)"
            />
            @if (filterQuery()) {
              <button type="button" class="nv-clear" [attr.aria-label]="dict().admin.navFilterClear" (click)="clearFilter()">
                <app-icon name="x" />
              </button>
            }
          </div>
        }
        <div class="nv-scroll" #scroller [attr.data-scroll-top]="fadeTop() ? '' : null" [attr.data-scroll-bottom]="fadeBottom() ? '' : null">
          <div class="nv-scroll-in" #scrollerIn>
            @for (section of filteredSections(); track section.key) {
              @if (section.label && collapsible()) {
                <div class="nv-grp" [class.open]="isOpen(section.key)">
                  <button
                    type="button"
                    class="sidenav-grp-btn"
                    [attr.aria-expanded]="isOpen(section.key)"
                    [attr.aria-controls]="listId(section.key)"
                    (click)="toggleGroup(section.key)"
                  >
                    @if (section.icon) {
                      <app-icon class="gico" [name]="section.icon" />
                    }
                    <span class="gl">
                      @for (part of highlight(section.label); track $index) {
                        @if (part.hit) {<mark>{{ part.text }}</mark>} @else {{{ part.text }}}
                      }
                    </span>
                    <span class="car" aria-hidden="true"></span>
                  </button>
                  <div class="nv-items" [id]="listId(section.key)" [class.shut]="!isOpen(section.key)">
                    <div class="nv-items-in">
                      @for (entry of section.entries; track entry.label) {
                        <ng-container *ngTemplateOutlet="link; context: { $implicit: entry }" />
                      }
                    </div>
                  </div>
                </div>
              } @else {
                @for (entry of section.entries; track entry.label) {
                  <ng-container *ngTemplateOutlet="link; context: { $implicit: entry }" />
                }
              }
            }
            @if (filterQuery().trim() && !filteredSections().length) {
              <p class="nv-empty" role="status">{{ dict().admin.navEmpty }}</p>
            }
          </div>
        </div>
      </nav>
      <ng-template #link let-entry>
        <a
          class="nv-link"
          [routerLink]="entry.routerLink"
          [queryParamsHandling]="entry.queryParamsHandling ?? null"
          routerLinkActive="on"
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="activeOptions(entry)"
          [attr.aria-label]="linkLabel(entry)"
        >
          @if (entry.icon) {
            <app-icon class="ico" [name]="entry.icon" />
          }
          <span class="nl">
            @for (part of highlight(entry.label); track $index) {
              @if (part.hit) {<mark>{{ part.text }}</mark>} @else {{{ part.text }}}
            }
          </span>
          @if (entry.count !== undefined) {
            <span class="n">{{ entry.count }}</span>
          }
        </a>
      </ng-template>
    } @else {
      <nav class="sidenav" [attr.aria-label]="ariaLabel()">
        @for (entry of entries(); track entry.label) {
          @if (entry.group) {
            <div class="grp">{{ entry.group }}</div>
          }
          <a
            [routerLink]="entry.routerLink"
            [queryParamsHandling]="entry.queryParamsHandling ?? null"
            [class.indent]="!!entry.indent"
            routerLinkActive="on"
            [routerLinkActiveOptions]="{ exact: false }"
          >
            @if (entry.icon) {
              <app-icon class="ico" [name]="entry.icon" />
            }
            {{ entry.label }}
            @if (entry.count !== undefined) {
              <span class="n" [class.zero]="entry.count === 0">{{ entry.count }}</span>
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

  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly navId = `sn${nextNavId++}`;
  private readonly filterInput = viewChild<ElementRef<HTMLInputElement>>('filterInput');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly scrollerIn = viewChild<ElementRef<HTMLElement>>('scrollerIn');

  readonly filterQuery = signal('');
  /** Doc 46 D2-2: whether the list can scroll up/down, for the edge fades. */
  readonly fadeTop = signal(false);
  readonly fadeBottom = signal(false);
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

  /** Links that prefix another entry's link (the admin's own "/admin"
   * overview): they are active only on an exact match, or Overview would be
   * highlighted on every screen. */
  private readonly prefixLinks = computed(() => {
    const links = this.entries().map((e) => (e.routerLink as string[]).join('/'));
    return new Set(links.filter((l) => links.some((o) => o !== l && o.startsWith(l + '/'))));
  });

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
    // Bring the current screen's row into view after every navigation:
    // the public chip row (below 900px, components.css) horizontally, the
    // admin list (doc 50 §8.1) vertically. Browser-only and after render:
    // afterNextRender never runs on the server. The admin pass runs again
    // once a group that just opened has finished growing (0.18s), since
    // until then the list can't scroll far enough to reach its last rows.
    afterNextRender(() => {
      this.revealActive();
      this.watchScroll();
    });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() =>
        afterNextRender(
          () => {
            this.revealActive();
            if (this.collapsible()) setTimeout(() => this.revealActive(), 220);
          },
          { injector: this.injector },
        ),
      );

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

  /** Every admin link carries its label (and count) as aria-label: the
   * rail (doc 50 §8.2) shows icons only, and the tooltip reads it. */
  linkLabel(entry: SideNavEntry): string {
    return entry.count === undefined ? entry.label : `${entry.label} (${entry.count})`;
  }

  activeOptions(entry: SideNavEntry): { exact: boolean } {
    return this.prefixLinks().has((entry.routerLink as string[]).join('/')) ? EXACT : PREFIX;
  }

  listId(key: string): string {
    return `${this.navId}-${key}`;
  }

  highlight(label: string): LabelPart[] {
    return splitMatch(label, this.filterQuery());
  }

  clearFilter(): void {
    this.filterQuery.set('');
    this.filterInput()?.nativeElement.focus();
  }

  /** Esc clears the search. It only stops there when there was something
   * to clear: an empty box lets Esc through, so the phone drawer (which
   * listens on document) still closes on the next press. */
  onFilterEscape(event: Event): void {
    if (!this.filterQuery()) return;
    event.stopPropagation();
    this.filterQuery.set('');
  }

  /** Doc 46 D2-7: `/` jumps to the search, unless you're typing somewhere. */
  onDocumentKey(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || !this.filterable()) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const input = this.filterInput()?.nativeElement;
    // Hidden with the closed phone drawer: nothing to focus.
    if (!input || !input.getClientRects().length) return;
    event.preventDefault();
    input.focus();
  }

  /** Browser-only (afterNextRender): keeps the fade attributes in step with
   * the scroll position and with groups opening or closing. */
  private watchScroll(): void {
    const el = this.scroller()?.nativeElement;
    if (!el) return;
    const update = () => {
      this.fadeTop.set(el.scrollTop > 1);
      this.fadeBottom.set(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    };
    el.addEventListener('scroll', update, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(el);
      const inner = this.scrollerIn()?.nativeElement;
      if (inner) ro.observe(inner);
    }
    update();
    this.destroyRef.onDestroy(() => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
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

  /** Brings the active row into view without ever scrolling the page. The
   * public chip row: centred horizontally. The admin list and the
   * governance rail (which scrolls on its own from 900px): `block:'nearest'`
   * inside the nearest scroll box within the sidebar — `.nv-scroll` from
   * 1000px, the drawer itself below. Not `scrollIntoView()`, which also
   * scrolls the window whenever the row sits below the fold (the sticky
   * sidebar is taller than what shows until the header has scrolled away).
   * Public so the shell can call it when the drawer opens. */
  revealActive(): void {
    const nav = this.host.nativeElement.querySelector<HTMLElement>('.sidenav');
    const active = nav?.querySelector<HTMLElement>('a.on');
    if (!nav || !active) return;
    if (getComputedStyle(nav).flexDirection !== 'row') {
      // The admin list, and the governance rail, which scrolls on its own
      // from 900px (a no-op where nothing around the list scrolls).
      this.revealInList(active);
      return;
    }
    const navBox = nav.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    // scrollBy works in physical pixels, so this is correct in RTL and LTR
    // alike (scrollLeft's sign convention differs between the two).
    nav.scrollBy({ left: box.left + box.width / 2 - (navBox.left + navBox.width / 2), behavior: 'instant' as ScrollBehavior });
  }

  private revealInList(active: HTMLElement): void {
    const stop = this.host.nativeElement.closest('aside') ?? this.host.nativeElement;
    for (let box = active.parentElement; box; box = box.parentElement) {
      const overflowY = getComputedStyle(box).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && box.scrollHeight > box.clientHeight) {
        const top = box.getBoundingClientRect().top + box.clientTop;
        // Before the page has scrolled, the sticky governance rail can reach
        // past the window: count only the part on screen.
        const bottom = Math.min(top + box.clientHeight, window.innerHeight);
        const row = active.getBoundingClientRect();
        if (row.top < top) box.scrollTop -= top - row.top;
        else if (row.bottom > bottom) box.scrollTop += row.bottom - bottom;
        return;
      }
      if (box === stop) return;
    }
  }
}
