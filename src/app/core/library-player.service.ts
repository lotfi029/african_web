import { Injectable, computed, signal } from '@angular/core';
import type { LibraryItem } from './api-types.public';
import { safeEmbedUrl } from './embed-url';

/**
 * Library redesign (option D): the audio/podcast player that keeps playing
 * while the visitor moves around the library. One instance for the whole
 * app (the bar lives in the public shell, so it survives route changes);
 * the cards and item pages only ask it to play or stop.
 *
 * Only an item with a usable provider `embedUrl` can play (safeEmbedUrl —
 * the same origin allow-list as frame-src); anything else is ignored, and
 * its card links to its own page instead.
 */
@Injectable({ providedIn: 'root' })
export class LibraryPlayerService {
  private readonly current = signal<LibraryItem | null>(null);

  readonly item = this.current.asReadonly();
  readonly embedUrl = computed(() => safeEmbedUrl(this.current()?.embedUrl));

  canPlay(item: Pick<LibraryItem, 'embedUrl'>): boolean {
    return !!safeEmbedUrl(item.embedUrl);
  }

  isPlaying(item: Pick<LibraryItem, 'id'>): boolean {
    return this.current()?.id === item.id;
  }

  /** Plays `item`, or stops it if it is already the one playing. */
  toggle(item: LibraryItem): void {
    if (this.isPlaying(item)) this.stop();
    else if (this.canPlay(item)) this.current.set(item);
  }

  stop(): void {
    this.current.set(null);
  }
}
