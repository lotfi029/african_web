import type { MediaAsset } from './api-types.public';

/**
 * Doc 50 §1: one thumbnail rule for every library item and news post.
 *
 * The kinds a thumbnail can stand for, each with its fixed frame ratio, so
 * a card reserves its height before the image arrives and nothing below it
 * jumps (CLS).
 */
export type ThumbKind = 'video' | 'news' | 'audio' | 'podcast' | 'image' | 'document';

export const THUMB_RATIO: Record<ThumbKind, string> = {
  video: '16 / 9',
  news: '16 / 9',
  audio: '1 / 1',
  podcast: '1 / 1',
  image: '4 / 3',
  document: '3 / 4',
};

interface Thumbable {
  type?: string;
  coverAsset?: MediaAsset | null;
  /** An image item's own file, where the API sends one alongside (or instead of) a cover. */
  asset?: MediaAsset | null;
}

/** The image to show: the cover, else (for an image item) the item's own image, else null → the fallback tile. */
export function thumbFor(item: Thumbable): MediaAsset | null {
  if (item.coverAsset) return item.coverAsset;
  if (item.type === 'image' && item.asset && item.asset.kind === 'image') return item.asset;
  return null;
}
