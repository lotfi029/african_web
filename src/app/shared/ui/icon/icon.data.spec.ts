import { describe, expect, it } from 'vitest';
import { CHANNEL_ICON_KEYS, CHANNEL_ICON_LABELS, channelIconSvg, isChannelIconKey } from './icon.data';

describe('channel icon data (doc 50 §5.1)', () => {
  it('has the API\'s 27 keys, each with an svg and ar/en labels', () => {
    expect(CHANNEL_ICON_KEYS.length).toBe(27);
    for (const k of CHANNEL_ICON_KEYS) {
      expect(channelIconSvg(k)).toMatch(/^<svg viewBox="0 0 24 24"/);
      expect(CHANNEL_ICON_LABELS[k].ar).toBeTruthy();
      expect(CHANNEL_ICON_LABELS[k].en).toBeTruthy();
    }
  });
  it('draws brands filled in currentColor and the generic keys stroked', () => {
    expect(channelIconSvg('whatsapp')).toContain('fill="currentColor"');
    expect(channelIconSvg('hours')).toContain('stroke="currentColor"');
  });
  it('knows its keys', () => {
    expect(isChannelIconKey('x')).toBe(true);
    expect(isChannelIconKey('myspace')).toBe(false);
    expect(channelIconSvg('myspace')).toBe('');
  });
});
