import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { AdminOverviewStore } from '../admin-overview.store';
import { adminScreensByGroup } from '../admin-nav-data';
import type { AdminOverview } from '../../../core/api-types.admin';
import type { AdminSubmission, PagedResult } from '../../../core/api-types.admin';
import type { UiStrings } from '../../../core/i18n-strings';

/** Overview's own hand-picked KPI row (plan P4, screenshot 11): the
 * prototype shows exactly 4 tiles — library, members, governance
 * documents, messages & donations — not one tile per backing collection
 * (the old behaviour here rendered all ~13). Each maps to one collection
 * `GET admin/overview` already returns, except `submissions`, which isn't
 * one of that endpoint's "has an isPublished column" collections at all
 * (`overview.controller.ts`) — it's a workflow inbox, counted separately
 * below. */
const LIBRARY_ROUTE = ['/admin', 'library', 'audios'];
const MEMBERS_ROUTE = ['/admin', 'governance', 'members'];
const GOVDOCS_ROUTE = ['/admin', 'governance', 'govdocs'];
const SUBMISSIONS_ROUTE = ['/admin', 'submissions'];

/** Public homepage copy (`dict().home`) for the `.map` panel's row titles
 * — the prototype's own site-map rows show the section's real content
 * title, not its admin-menu label (that label is the `.tagx` pill text
 * instead). Screens with no dedicated home-page title (hero) fall back to
 * their admin-menu label — see `homeSectionTitle()`. */
type HomeSectionTitleKey = 'statsT' | 'newsT' | 'prodT' | 'aboutT' | 'featT' | 'partT' | 'contactT';

const HOME_TITLE_KEY: Partial<Record<string, HomeSectionTitleKey>> = {
  stats: 'statsT',
  news: 'newsT',
  products: 'prodT',
  about: 'aboutT',
  features: 'featT',
  partners: 'partT',
  contact: 'contactT',
};

/**
 * `/admin` index (plan B6) — replaces `admin-placeholder.component.ts`.
 * `GET admin/overview` carries both the per-collection counts and the
 * recent-changes feed (confirmed live — `collections` is an array, not a
 * `Record`, and `recentActivity` is a lighter shape than the full
 * audit-log entry; `api-types.admin.ts`'s `AdminOverview` was corrected to
 * match). Read through `AdminOverviewStore` (plan P3), not fetched here
 * directly — `AdminShellComponent`'s side-nav counts need the same
 * response, and `ensureLoaded()` means only one of the two ever actually
 * requests it.
 *
 * Below the KPI row, plan P4 restores the prototype's site map — `.map`
 * of the home page's own sections, then `.mapgrid` of every library/
 * governance/other page — built from the same `ADMIN_SCREENS` list the
 * side nav renders (`adminScreensByGroup`), so the map can't drift from
 * the nav it mirrors.
 */
@Component({
  selector: 'app-admin-overview',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './overview.component.css',
  template: `
    <div class="adm-h">
      <div>
        <span class="where">africadawah.org</span>
        <h1>{{ dict().admin.menu.overview }}</h1>
        <p>{{ dict().admin.note }}</p>
      </div>
      <a class="btn btn-ghost sm" href="/" target="_blank" rel="noopener">{{ dict().admin.preview }}</a>
    </div>

    <div class="kcards">
      @for (t of kpis(); track t.label) {
        <a class="kc" [routerLink]="t.routerLink">
          <b>{{ t.value }}</b>
          <span>{{ t.label }}</span>
        </a>
      }
    </div>

    <!-- C1 (docs/39 P2 item 8): recent activity moved up, ahead of the two
         site-map panels below -- on a phone the full map used to come
         first and push activity (and the map itself) far down the page. -->
    <div class="panel">
      <h3>{{ dict().admin.recent }}</h3>
      @if (data(); as ov) {
        @if (ov.recentActivity.length) {
          <div class="actlog">
            @for (entry of ov.recentActivity; track entry.id) {
              <div>
                <span class="when">{{ formatTime(entry.createdAt) }}</span>
                <span>{{ activityLine(entry) }}</span>
              </div>
            }
          </div>
        } @else {
          <p class="hint">{{ dict().admin.noActivity }}</p>
        }
      }
    </div>

    <!-- Each site-map panel is a <details>, open by default at >=1000px
         (wideByDefault(), read once from matchMedia) and closed below --
         this is what actually gets a 4,400px phone overview down near
         1,600px; the KPIs and recent activity above already fit in one
         screenful either way. -->
    <details class="panel adm-map-grp" [open]="wideByDefault()">
      <summary>
        <h3>
          {{ dict().admin.groups.home }} <span class="pill ok">{{ homeSections().length }}</span>
          <span class="car" aria-hidden="true"></span>
        </h3>
      </summary>
      <div class="map">
        @for (s of homeSections(); track s.key) {
          <a [routerLink]="s.routerLink">
            <span class="num">{{ pad(s.index) }}</span>
            <span><b>{{ s.title }}</b><span>{{ dict().admin.sectionOf }}</span></span>
            <span class="tagx">{{ s.label }} →</span>
          </a>
        }
      </div>
    </details>

    <details class="panel adm-map-grp" [open]="wideByDefault()">
      <summary>
        <h3>
          {{ dict().admin.groups.library }} · {{ dict().admin.groups.gov }} · {{ dict().admin.groups.other }}
          <span class="pill ok">{{ otherPages().length }}</span>
          <span class="car" aria-hidden="true"></span>
        </h3>
      </summary>
      <div class="mapgrid">
        @for (p of otherPages(); track p.key) {
          <a [routerLink]="p.routerLink">
            <b>{{ p.label }}</b>
            <span>/{{ p.path }}</span>
            <span class="go">{{ p.label }} →</span>
          </a>
        }
      </div>
    </details>
  `,
})
export class AdminOverviewComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(AdminOverviewStore);

  readonly dict = this.localeSvc.dict;
  readonly data = this.store.data;

  // C1: the breakpoint admin.css's own `.adm` grid already switches on
  // (1000px, side nav becomes a real column) -- read once at construction,
  // not a live-resizing listener, since "open by default at >=1000px" is a
  // starting state, not a rule that should collapse a group a visitor just
  // opened out from under them on an in-between resize. `typeof window`
  // guards the same way other admin components' construction-time reads
  // do (this route is RenderMode.Client, so `window` exists whenever this
  // component is ever actually running).
  readonly wideByDefault = signal(typeof window !== 'undefined' ? window.matchMedia('(min-width: 1000px)').matches : true);

  // Not part of `AdminOverview` (see the module doc comment) — fetched
  // once, the same shape `submissions.component.ts` itself fetches, and
  // counted client-side the same way that screen's own status pill does
  // ('new'/'pending' = unhandled).
  private readonly submissionsUnhandled = signal<number | null>(null);

  readonly kpis = computed<{ label: string; value: string; routerLink: string[] }[]>(() => {
    const ov = this.data();
    if (!ov) return [];
    const a = this.dict().admin;
    const find = (collection: string) => ov.collections.find((c) => c.collection === collection);
    const tiles: { label: string; value: string; routerLink: string[] }[] = [];
    const lib = find('library_items');
    if (lib) tiles.push({ label: this.dict().nav.library, value: `${lib.published}/${lib.total}`, routerLink: LIBRARY_ROUTE });
    const members = find('body_members');
    if (members) tiles.push({ label: a.menu.members, value: `${members.published}/${members.total}`, routerLink: MEMBERS_ROUTE });
    const docs = find('documents');
    if (docs) tiles.push({ label: a.menu.govdocs, value: `${docs.published}/${docs.total}`, routerLink: GOVDOCS_ROUTE });
    const submissions = this.submissionsUnhandled();
    if (submissions !== null) tiles.push({ label: a.menu.submissions, value: String(submissions), routerLink: SUBMISSIONS_ROUTE });
    return tiles;
  });

  readonly homeSections = computed(() => {
    const dict = this.dict();
    return adminScreensByGroup(dict, ['home']).map((s, i) => ({
      ...s,
      index: i + 1,
      title: this.homeSectionTitle(s.key, dict),
    }));
  });

  readonly otherPages = computed(() => adminScreensByGroup(this.dict(), ['library', 'gov', 'other']));

  constructor() {
    // Normally already loaded by `AdminShellComponent` (the parent route,
    // always mounted first) — `ensureLoaded()` is a no-op then. Kept here
    // too so this screen doesn't depend on load order to render.
    this.store.ensureLoaded();

    this.api
      .raw<PagedResult<AdminSubmission>>('get', '/submissions', undefined, { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.submissionsUnhandled.set(res.data.filter((s) => s.status === 'new' || s.status === 'pending').length);
      });
  }

  private homeSectionTitle(key: string, dict: UiStrings): string {
    const titleKey = HOME_TITLE_KEY[key];
    return titleKey ? dict.home[titleKey] : (dict.admin.menu[key as keyof UiStrings['admin']['menu']] ?? key);
  }

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleString(this.localeSvc.locale() === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  activityLine(entry: AdminOverview['recentActivity'][number]): string {
    return `${entry.action} · ${entry.entityType}${entry.entityLabel ? ' · ' + entry.entityLabel : ''}`;
  }
}
