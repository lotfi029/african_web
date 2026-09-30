import { describe, expect, it } from 'vitest';
import { buildMapEmbed } from './map-embed';

// Doc 46 F2: the map URL is built from numbers only.
describe('buildMapEmbed', () => {
  it('builds an OpenStreetMap embed with a bbox and marker', () => {
    const m = buildMapEmbed({ lat: 24.7136, lng: 46.6753, zoom: 15, provider: 'osm' })!;
    expect(m.embedUrl.startsWith('https://www.openstreetmap.org/export/embed.html?bbox=')).toBe(true);
    expect(m.embedUrl).toContain('marker=24.713600,46.675300');
    expect(m.directionsUrl.startsWith('https://www.openstreetmap.org/directions?')).toBe(true);
  });

  it('builds a Google embed', () => {
    const m = buildMapEmbed({ lat: 24.7, lng: 46.6, zoom: 12, provider: 'google' })!;
    expect(m.embedUrl).toBe('https://www.google.com/maps?q=24.700000,46.600000&z=12&output=embed');
  });

  it('refuses a point that is not a coordinate', () => {
    expect(buildMapEmbed(null)).toBeNull();
    expect(buildMapEmbed({ lat: Number.NaN, lng: 1, zoom: 5, provider: 'osm' })).toBeNull();
    expect(buildMapEmbed({ lat: 91, lng: 1, zoom: 5, provider: 'osm' })).toBeNull();
    // A string smuggled in through the JSON can't become part of the URL.
    expect(buildMapEmbed({ lat: '1"><script>' as unknown as number, lng: 1, zoom: 5, provider: 'osm' })).toBeNull();
  });
});
