import { describe, expect, it } from 'vitest';
import { channelIcon, channelLink, isExternalLink, legacyChannelHref } from './channel';
import type { Channel } from './api-types.public';

const ch = (o: Partial<Channel>): Channel => ({ id: '1', type: 'phone', label: 'ل', value: null, url: null, iconAssetId: null, sortOrder: 1, ...o }) as Channel;

describe('channel helpers (doc 50 §5.3)', () => {
  it('uses the API icon, else the type default', () => {
    expect(channelIcon(ch({ type: 'social', icon: 'instagram' }))).toBe('instagram');
    expect(channelIcon(ch({ type: 'social' }))).toBe('website');
    expect(channelIcon(ch({ type: 'hours', icon: 'not-a-key' as never }))).toBe('hours');
  });

  it("uses the API href when sent, null included", () => {
    expect(channelLink(ch({ type: 'phone', value: '0561680733', href: 'tel:+966561680733' }))).toBe('tel:+966561680733');
    expect(channelLink(ch({ type: 'social', url: 'https://x.com/a', href: null }))).toBeNull();
  });

  it('falls back to the legacy builder only without href (older API)', () => {
    expect(channelLink(ch({ type: 'whatsapp', value: '0561680733' }))).toBe('https://wa.me/966561680733');
    expect(channelLink(ch({ type: 'address', value: 'الرياض' }))).toBeNull();
    expect(legacyChannelHref(ch({ type: 'email', value: 'a@b.org' }))).toBe('mailto:a@b.org');
  });

  it('tells external links apart', () => {
    expect(isExternalLink('https://wa.me/1')).toBe(true);
    expect(isExternalLink('tel:+1')).toBe(false);
    expect(isExternalLink(null)).toBe(false);
  });
});
