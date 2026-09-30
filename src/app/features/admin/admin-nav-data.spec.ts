import { describe, expect, it } from 'vitest';
import { buildAdminNav } from './admin-nav-data';
import { T } from '../../core/i18n-strings';

// Doc 46 D2-8: every group row has an icon, set on the group's first entry.
describe('buildAdminNav', () => {
  it('gives every group an icon, only on its first entry', () => {
    const entries = buildAdminNav(T.ar, true);
    const firsts = entries.filter((e) => e.group);
    expect(firsts.length).toBeGreaterThan(0);
    for (const e of firsts) expect(e.groupIcon, e.group).toBeTruthy();
    for (const e of entries.filter((x) => !x.group)) expect(e.groupIcon).toBeUndefined();
  });

  it('still hides admin-only screens from an editor', () => {
    const keys = buildAdminNav(T.en, false).map((e) => e.label);
    expect(keys).not.toContain(T.en.admin.menu.settings);
  });
});
