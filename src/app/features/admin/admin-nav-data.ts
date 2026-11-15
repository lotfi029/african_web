import type { SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';
import type { IconName } from '../../shared/ui/icon/icon.component';
import type { UiStrings } from '../../core/i18n-strings';
import type { AdminOverview } from '../../core/api-types.admin';

/**
 * Static screen -> route map (plan B2), one entry per `admin.menu` key.
 * `menu`'s 29 keys (24 page-map screens + `overview` + the 4 new Operations
 * screens, `sessions` reusing B1's own screen — plan Decision 2/3) are the
 * single source of truth for which screens exist; this file only adds the
 * route each one resolves to. Kept as a flat list, not derived from
 * `i18n-strings.ts`'s `groups`/`menu` shape, so a screen's route survives
 * independently of dictionary key ordering.
 *
 * `icon` (plan P3, screenshot 11) ports the prototype's per-row icon from
 * the shared `icon.component.ts` stroke set — a mapping onto an existing
 * 22-icon inventory, not new artwork. `collection` (plan P3) names the key
 * in `AdminOverview.collections[]` this screen's count comes from, where
 * one exists; `buildAdminNav` looks it up per render rather than this file
 * hardcoding a number. Left `undefined` for screens the overview payload
 * can't resolve to a single collection (library's four sub-types and
 * governance's three document types all share one backend collection each
 * — `library_items` / `documents` — that a single count can't be split
 * across without an API change, out of scope here; see docs/35).
 */
const ADMIN_SCREENS: {
  key: keyof UiStrings['admin']['menu'];
  group: keyof UiStrings['admin']['groups'] | null;
  path: string[];
  icon: IconName;
  collection?: string;
  /** Doc 52 §1.6: a document category slug — the count comes from `overview.documentsByCategory`. */
  docCategory?: string;
}[] = [
  { key: 'overview', group: null, path: [], icon: 'grid' },
  { key: 'hero', group: 'home', path: ['hero'], icon: 'video' },
  { key: 'stats', group: 'home', path: ['stats'], icon: 'chart', collection: 'stats' },
  { key: 'news', group: 'home', path: ['news'], icon: 'file', collection: 'posts' },
  { key: 'beneficiaries', group: 'home', path: ['beneficiaries'], icon: 'heart', collection: 'beneficiary_posts' },
  { key: 'products', group: 'home', path: ['products'], icon: 'tag', collection: 'products' },
  { key: 'about', group: 'home', path: ['about'], icon: 'shield', collection: 'about_items' },
  { key: 'features', group: 'home', path: ['features'], icon: 'gear' },
  { key: 'partners', group: 'home', path: ['partners'], icon: 'users', collection: 'partners' },
  { key: 'contact', group: 'home', path: ['contact'], icon: 'mail', collection: 'channels' },
  { key: 'audios', group: 'library', path: ['library', 'audios'], icon: 'audio' },
  { key: 'videos', group: 'library', path: ['library', 'videos'], icon: 'video' },
  { key: 'podcasts', group: 'library', path: ['library', 'podcasts'], icon: 'podcast' },
  { key: 'images', group: 'library', path: ['library', 'images'], icon: 'image' },
  // API 021: books and files (library_documents) — one screen, split by `type`.
  { key: 'books', group: 'library', path: ['library', 'books'], icon: 'book' },
  { key: 'files', group: 'library', path: ['library', 'files'], icon: 'file' },
  // Doc 52 §1.6: the assembly hub first, then one screen per document
  // category, each counted from overview.documentsByCategory.
  { key: 'assembly', group: 'gov', path: ['governance', 'assembly'], icon: 'scale' },
  { key: 'members', group: 'gov', path: ['governance', 'members'], icon: 'users', collection: 'body_members' },
  // 018: the organisational structure (About → Organisational structure).
  { key: 'orgChart', group: 'gov', path: ['org-chart'], icon: 'users', collection: 'org_positions' },
  { key: 'meetings', group: 'gov', path: ['governance', 'meetings'], icon: 'cal', collection: 'meetings' },
  { key: 'plans', group: 'gov', path: ['governance', 'docs', 'plans'], icon: 'plan', docCategory: 'plans' },
  { key: 'strategicPlans', group: 'gov', path: ['governance', 'docs', 'strategic-plans'], icon: 'plan', docCategory: 'strategic-plans' },
  { key: 'financialReports', group: 'gov', path: ['governance', 'docs', 'financial-reports'], icon: 'chart', docCategory: 'financial-reports' },
  { key: 'reports', group: 'gov', path: ['governance', 'docs', 'reports'], icon: 'doc', docCategory: 'reports' },
  { key: 'policies', group: 'gov', path: ['governance', 'docs', 'policies'], icon: 'doc', docCategory: 'policies' },
  { key: 'regulations', group: 'gov', path: ['governance', 'docs', 'regulations'], icon: 'scale', docCategory: 'regulations' },
  { key: 'committees', group: 'gov', path: ['governance', 'docs', 'committees'], icon: 'users', docCategory: 'committees' },
  { key: 'govdocs', group: 'gov', path: ['governance', 'docs', 'governance'], icon: 'doc', docCategory: 'governance' },
  { key: 'licences', group: 'gov', path: ['licences'], icon: 'shield', collection: 'licences' },
  { key: 'gate', group: 'other', path: ['gate'], icon: 'globe', collection: 'languages' },
  { key: 'media', group: 'site', path: ['media'], icon: 'image' },
  { key: 'submissions', group: 'site', path: ['submissions'], icon: 'msg' },
  { key: 'settings', group: 'site', path: ['settings'], icon: 'gear' },
  { key: 'audit', group: 'site', path: ['audit'], icon: 'shield' },
  { key: 'editors', group: 'system', path: ['users'], icon: 'users' },
  { key: 'mailSettings', group: 'ops', path: ['ops', 'mail-settings'], icon: 'mail' },
  { key: 'mailTemplates', group: 'ops', path: ['ops', 'mail-templates'], icon: 'mail' },
  { key: 'mailLog', group: 'ops', path: ['ops', 'mail-log'], icon: 'mail' },
  { key: 'sessions', group: 'ops', path: ['account', 'sessions'], icon: 'shield' },
  { key: 'cache', group: 'ops', path: ['ops', 'cache'], icon: 'gear' },
];

/** Doc 46 D2-8: every group row carries an icon, drawn from the same
 * stroke set as the items. */
const GROUP_ICONS: Record<keyof UiStrings['admin']['groups'], IconName> = {
  home: 'home',
  library: 'book',
  gov: 'scale',
  other: 'file',
  site: 'globe',
  system: 'users',
  ops: 'gear',
};

/** Screens hidden from a non-admin role (plan B4: "an editor-role account
 * must not see hero/gate/settings at all — hide from nav, don't rely on
 * the 403"), extended to the rest of the Operations + Accounts screens,
 * which are admin-only server-side per doc 32 §1.7. */
const ADMIN_ONLY_KEYS = new Set<keyof UiStrings['admin']['menu']>(['hero', 'gate', 'settings', 'editors', 'mailSettings', 'mailTemplates', 'mailLog', 'cache', 'audit']);

/** `undefined` when `overview` hasn't loaded yet, or the screen has no
 * `collection` mapping — `SideNavEntry.count` is optional and the
 * template already renders nothing for it either way. */
function countFor(screen: (typeof ADMIN_SCREENS)[number], overview: AdminOverview | null): number | undefined {
  if (!overview) return undefined;
  // `documentsByCategory` is optional: an API older than doc 51 PR E sends none.
  if (screen.docCategory) return overview.documentsByCategory?.[screen.docCategory];
  if (!screen.collection) return undefined;
  return overview.collections.find((c) => c.collection === screen.collection)?.total;
}

export function buildAdminNav(dict: UiStrings, isAdmin: boolean, overview: AdminOverview | null = null): SideNavEntry[] {
  const a = dict.admin;
  let lastGroup: (typeof ADMIN_SCREENS)[number]['group'] = null;
  const entries: SideNavEntry[] = [];
  for (const screen of ADMIN_SCREENS) {
    if (!isAdmin && ADMIN_ONLY_KEYS.has(screen.key)) continue;
    const groupLabel = screen.group && screen.group !== lastGroup ? a.groups[screen.group] : undefined;
    lastGroup = screen.group;
    entries.push({
      routerLink: ['/admin', ...screen.path],
      label: a.menu[screen.key],
      group: groupLabel,
      // C2 (docs/39 P2 item 9): the stable, locale-independent key behind
      // `groupLabel` — SideNavComponent's collapse/filter persistence uses
      // this, not the localized label, so a group's open/closed state
      // (and localStorage key) doesn't reset when the visitor switches
      // between ar/en.
      groupKey: screen.group ?? undefined,
      groupIcon: groupLabel && screen.group ? GROUP_ICONS[screen.group] : undefined,
      icon: screen.icon,
      count: countFor(screen, overview),
    });
  }
  return entries;
}

/** A screen from `ADMIN_SCREENS`, resolved to routable/localized shape —
 * what the overview's `.map`/`.mapgrid` site-map panels render (plan P4).
 * Built from the same list `buildAdminNav` uses, so the map can't drift
 * from the nav it mirrors. */
export interface AdminScreenLink {
  key: string;
  label: string;
  routerLink: string[];
  path: string;
}

export function adminScreensByGroup(dict: UiStrings, groups: (keyof UiStrings['admin']['groups'])[]): AdminScreenLink[] {
  return ADMIN_SCREENS.filter((s) => s.group && groups.includes(s.group)).map((s) => ({
    key: s.key,
    label: dict.admin.menu[s.key],
    routerLink: ['/admin', ...s.path],
    path: s.path.join('/'),
  }));
}
