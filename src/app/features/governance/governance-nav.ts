import { BODY_HUB_SLUGS, DOCUMENT_CATEGORY_SLUGS, MEETING_BODY_SLUGS, MEMBER_BODY_SLUGS, governanceItems, type GovSlug } from '../../core/nav-data';
import type { Locale, UiStrings } from '../../core/i18n-strings';
import type { GovDocCategorySlug, HomePayload } from '../../core/api-types.public';
import type { SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';

/**
 * The governance side nav, shared by the governance pages, the assembly hub
 * and the licensing page (doc 46 F1). Built from GOVERNANCE_NAV (doc 52
 * §1.3): one group label per group, the hub's pages indented under it.
 * FR-V-07 (plan C2): /home's governance summary supplies the counts; a page
 * with no count (licensing) shows no badge.
 */
export function governanceSideNav(dict: UiStrings, locale: Locale, gov: HomePayload['governance'] | undefined): SideNavEntry[] {
  let lastGroup: string | undefined;
  return governanceItems().map((item) => {
    const group = item.group !== lastGroup ? dict.govGroups[item.group] : undefined;
    lastGroup = item.group;
    return {
      routerLink: ['/', locale, 'governance', item.slug],
      label: dict.gov[item.slug],
      group,
      count: governanceCount(item.slug, gov),
      indent: item.sub || undefined,
    };
  });
}

export function governanceCount(slug: GovSlug, gov: HomePayload['governance'] | undefined): number | undefined {
  if (!gov) return undefined; // /home not resolved yet — badge stays hidden rather than showing a stale 0
  // A hub has no count of its own: its members and meetings pages, just
  // below it, carry theirs (a summed number would match nothing on the page).
  if (BODY_HUB_SLUGS[slug]) return undefined;
  const memberBody = MEMBER_BODY_SLUGS[slug];
  if (memberBody) return gov.members[memberBody];
  const meetingBody = MEETING_BODY_SLUGS[slug];
  if (meetingBody) return gov.meetings[meetingBody];
  if (DOCUMENT_CATEGORY_SLUGS.has(slug)) return gov.documents.byCategory[slug as GovDocCategorySlug] ?? 0;
  return undefined;
}
