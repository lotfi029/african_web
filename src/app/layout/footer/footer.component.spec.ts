import { describe, expect, it } from 'vitest';
import { dedupeChannels, socialIconFor } from './footer.component';
import type { Channel } from '../../core/api-types.public';

// A2 (docs/39 §3 item 15): the live channel labels are Arabic ("فيسبوك",
// "يوتيوب"...), so matching on the URL's host is what actually gets the
// right icon once the association fills in its social URLs — the label
// match is only the fallback for a channel with no URL yet.
describe('socialIconFor', () => {
  it.each([
    ['https://facebook.com/homeafrican', 'facebook'],
    ['https://www.facebook.com/homeafrican', 'facebook'],
    ['https://fb.com/homeafrican', 'facebook'],
    ['https://youtube.com/@homeafrican', 'youtube'],
    ['https://youtu.be/abc123', 'youtube'],
    ['https://instagram.com/homeafrican', 'instagram'],
    ['https://tiktok.com/@homeafrican', 'tiktok'],
    ['https://x.com/homeafrican', 'twitter'],
    ['https://twitter.com/homeafrican', 'twitter'],
    ['https://t.me/homeafrican', 'telegram'],
    ['https://wa.me/966561680733', 'whatsapp'],
    ['https://whatsapp.com/channel/abc', 'whatsapp'],
    ['https://linkedin.com/company/homeafrican', 'linkedin'],
    ['https://snapchat.com/add/homeafrican', 'snapchat'],
  ])('matches %s -> %s from the URL host, regardless of label language', (url, expected) => {
    expect(socialIconFor('فيسبوك', url)).toBe(expected);
  });

  it('falls back to the label pattern when the URL is missing', () => {
    expect(socialIconFor('Instagram', null)).toBe('instagram');
  });

  it('falls back to the generic link icon for an Arabic label with no URL and no keyword match', () => {
    expect(socialIconFor('قناة أخرى', null)).toBe('link');
  });

  it('falls back to the generic link icon for an unparsable URL and an unmatched label', () => {
    expect(socialIconFor('قناة أخرى', 'not-a-real-url')).toBe('link');
  });

  it('ignores a host this list does not recognise and falls back to the label', () => {
    expect(socialIconFor('Facebook', 'https://example.com/homeafrican')).toBe('facebook');
  });
});

// Doc 46 C4-4: the phone number showed twice in the footer.
describe('dedupeChannels', () => {
  const ch = (id: string, type: Channel['type'], value: string): Channel =>
    ({ id, type, label: type, value, url: null, iconAssetId: null, sortOrder: Number(id) });

  it('keeps one of each type + value, ignoring spaces', () => {
    const out = dedupeChannels([ch('1', 'phone', '0561680733'), ch('2', 'phone', '056 168 0733'), ch('3', 'whatsapp', '0561680733')]);
    expect(out.map((c) => c.id)).toEqual(['1', '3']);
  });
});
