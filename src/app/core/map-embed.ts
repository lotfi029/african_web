/**
 * Doc 46 F2: the contact page's map, built from numbers only — lat, lng and
 * zoom from site settings — never from an admin-supplied URL. The two
 * origins used here are the only ones `server.ts` allows in `frame-src` for
 * maps.
 */
export interface MapPoint {
  lat: number;
  lng: number;
  zoom: number;
  provider: 'osm' | 'google';
}

export interface MapLinks {
  embedUrl: string;
  directionsUrl: string;
}

function num(value: number, digits = 6): string {
  return value.toFixed(digits);
}

/** null when the point isn't a usable coordinate (the page then shows the placeholder). */
export function buildMapEmbed(point: MapPoint | null | undefined): MapLinks | null {
  if (!point) return null;
  const { lat, lng, provider } = point;
  if (![lat, lng, point.zoom].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const zoom = Math.min(19, Math.max(3, Math.round(point.zoom)));
  if (provider === 'google') {
    return {
      embedUrl: `https://www.google.com/maps?q=${num(lat)},${num(lng)}&z=${zoom}&output=embed`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${num(lat)},${num(lng)}`,
    };
  }
  // OpenStreetMap's embed takes a bounding box, not a zoom: a box one
  // 256px tile wide at this zoom, centred on the point, half as tall.
  const dLng = 360 / 2 ** zoom;
  const dLat = dLng / 2;
  const bbox = [lng - dLng / 2, lat - dLat / 2, lng + dLng / 2, lat + dLat / 2].map((v) => num(v)).join(',');
  return {
    embedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${num(lat)},${num(lng)}`,
    directionsUrl: `https://www.openstreetmap.org/directions?to=${num(lat)}%2C${num(lng)}#map=${zoom}/${num(lat)}/${num(lng)}`,
  };
}
