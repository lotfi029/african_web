import { GOVERNANCE_PAGES, MEMBER_BODY_SLUGS, MEETING_BODY_SLUGS, DOCUMENT_CATEGORY_SLUGS, type GovSlug } from '../../core/nav-data';
import type { Locale, UiStrings } from '../../core/i18n-strings';
import type { GovDocCategorySlug, HomePayload } from '../../core/api-types.public';
import type { SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';

/**
 * The governance side nav, shared by the governance pages and the licensing
 * page (doc 46 F1). FR-V-07 (plan C2): /home's governance summary supplies
 * the counts for the member bodies, meeting bodies and document categories;
 * a page with no count (licensing) shows no badge.
 */
export function governanceSideNav(dict: UiStrings, locale: Locale, gov: HomePayload['governance'] | undefined): SideNavEntry[] {
  let lastGroup: string | undefined;
  return GOVERNANCE_PAGES.map((page) => {
    const groupLabel =
      page.group !== lastGroup ? (page.group === 'members' ? dict.govGroups.members : page.group === 'meetings' ? dict.govGroups.meetings : dict.govGroups.docs) : undefined;
    lastGroup = page.group;
    return { routerLink: ['/', locale, 'governance', page.slug], label: dict.gov[page.slug], group: groupLabel, count: governanceCount(page.slug, gov) };
  });
}

export function governanceCount(slug: GovSlug, gov: HomePayload['governance'] | undefined): number | undefined {
  if (!gov) return undefined; // /home not resolved yet — badge stays hidden rather than showing a stale 0
  const memberBody = MEMBER_BODY_SLUGS[slug];
  if (memberBody) return gov.members[memberBody];
  const meetingBody = MEETING_BODY_SLUGS[slug];
  if (meetingBody) return gov.meetings[meetingBody];
  if (DOCUMENT_CATEGORY_SLUGS.has(slug)) return gov.documents.byCategory[slug as GovDocCategorySlug] ?? 0;
  return undefined;
}
