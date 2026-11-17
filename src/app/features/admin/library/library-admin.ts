import type { LibrarySlug } from '../../../core/nav-data';

/** The library's six types as the admin API spells them. */
export type AdminLibType = 'audio' | 'video' | 'podcast' | 'image' | 'book' | 'file';

/**
 * Library redesign (admin option B): where each type lives — link items in
 * `admin/library`, books and files in `admin/library-documents` — and its
 * public section slug.
 */
export const ADMIN_LIB: Record<AdminLibType, { collection: 'library' | 'library-documents'; slug: LibrarySlug }> = {
  audio: { collection: 'library', slug: 'audios' },
  video: { collection: 'library', slug: 'videos' },
  podcast: { collection: 'library', slug: 'podcasts' },
  image: { collection: 'library', slug: 'images' },
  book: { collection: 'library-documents', slug: 'books' },
  file: { collection: 'library-documents', slug: 'files' },
};

export const TYPE_BY_SLUG: Record<LibrarySlug, AdminLibType> = {
  audios: 'audio',
  videos: 'video',
  podcasts: 'podcast',
  images: 'image',
  books: 'book',
  files: 'file',
};

/** The API's TYPE_SOURCE_MATRIX (library-items.controller.ts): which providers each link type accepts. */
export const TYPE_SOURCES: Partial<Record<AdminLibType, readonly string[]>> = {
  video: ['youtube'],
  audio: ['soundcloud', 'spotify'],
  podcast: ['spotify', 'soundcloud', 'youtube'],
};

export const PROVIDER_NAMES: Record<string, string> = { youtube: 'YouTube', soundcloud: 'SoundCloud', spotify: 'Spotify' };

/** The keys each admin create/update schema accepts (both are `.strict()` on the API). */
export const ITEM_KEYS = [
  'type', 'titleAr', 'titleEn', 'nativeTitle', 'descriptionAr', 'descriptionEn', 'languageCode', 'presenterAr', 'presenterEn',
  'seriesAr', 'seriesEn', 'episodeNo', 'durationSeconds', 'publishedOn', 'sourceUrl', 'coverAssetId', 'isPublished', 'isFeatured',
] as const;
export const DOC_KEYS = [
  'type', 'titleAr', 'titleEn', 'descriptionAr', 'descriptionEn', 'authorAr', 'authorEn', 'languageCode', 'coverAssetId', 'fileAssetId', 'externalUrl', 'isPublished',
] as const;

/** Seconds as m:ss or h:mm:ss ('' for none). */
export function formatClock(seconds: number | null | undefined): string {
  if (!seconds || seconds < 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** "m:ss", "h:mm:ss" or a plain number of minutes → seconds; null for empty or unreadable. */
export function parseClock(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  if (/^\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 60);
  const parts = v.split(':').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return null;
  return nums.reduce((total, n) => total * 60 + n, 0);
}
