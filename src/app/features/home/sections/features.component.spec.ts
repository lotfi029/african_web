import { describe, expect, it } from 'vitest';
import { iconFor } from './features.component';
import type { AboutItem } from '../../../core/api-types.public';

// Plan D12/C5: every about_items.icon is null in the live seed data today
// (verified), so the item.icon path is not exercisable end-to-end in the
// browser right now — a screenshot only ever shows the fallback branch.
function item(overrides: Partial<AboutItem>): AboutItem {
  return { id: '1', kind: 'feature', title: 'Feature', body: null, sortOrder: 1, icon: null, ...overrides };
}

describe('iconFor', () => {
  it('falls back to the generic icon when icon is null', () => {
    expect(iconFor(item({ icon: null }))).toBe('shield');
  });

  it('renders the item icon when it is a recognised name', () => {
    expect(iconFor(item({ icon: 'globe' }))).toBe('globe');
  });

  it('falls back to the generic icon for an unrecognised backend value', () => {
    // A value this frontend's IconName union doesn't (yet) know about —
    // e.g. a name added to the backend's check constraint without a
    // matching release here — must degrade instead of rendering an empty
    // <svg>.
    expect(iconFor(item({ icon: 'not-a-real-icon-name' }))).toBe('shield');
  });

  it('falls back to the generic icon for an empty string', () => {
    expect(iconFor(item({ icon: '' }))).toBe('shield');
  });
});
