/**
 * Doc 50 §3: helpers shared by the member cards and the profile page.
 */

/** The public members page of each governance body. */
export const MEMBER_PAGE_OF: Record<'assembly' | 'board', 'assembly-members' | 'board-members'> = {
  assembly: 'assembly-members',
  board: 'board-members',
};

// Honorifics skipped when picking the initial, so "الدكتور عبدالرحمن" is "ع", not "ا".
const TITLES = new Set(['الدكتور', 'د.', 'د', 'الشيخ', 'الأستاذ', 'الاستاذ', 'المهندس', 'م.', 'أ.', 'أ.د.', 'dr', 'dr.', 'sheikh', 'prof', 'prof.', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'eng.']);

/** One letter for the avatar when there is no photo. */
export function memberInitial(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const word = words.find((w) => !TITLES.has(w.toLowerCase())) ?? words[0] ?? '';
  return word.charAt(0).toUpperCase();
}

/** `tel:` from a displayed number: keep `+` and digits only. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
