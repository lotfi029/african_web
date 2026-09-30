import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AudioRowComponent } from './audio-row.component';
import type { LibraryItem } from '../../../core/api-types.public';

// Doc 46 C2: an audio/podcast row carries its cover under the play button.
function item(type: 'audio' | 'podcast', cover: string | null): LibraryItem {
  return {
    id: '1', slug: 's', type, title: 'T', nativeTitle: null, languageCode: 'ha', presenter: null, series: null, episodeNo: null,
    durationSeconds: 60, publishedOn: null, description: null, sourceType: 'upload', sourceUrl: null, embedUrl: null, isAvailable: true,
    coverAsset: cover ? { id: 'a', publicId: cover, kind: 'image', mimeType: 'image/webp', sizeBytes: 1, widthPx: 1, heightPx: 1, alt: null, previewReady: true } : null,
  } as unknown as LibraryItem;
}

function render(it: LibraryItem): HTMLElement {
  const fixture = TestBed.createComponent(AudioRowComponent);
  fixture.componentRef.setInput('item', it);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('AudioRowComponent', () => {
  it('renders the cover thumbnail with the 44px play button over it', () => {
    const el = render(item('audio', 'c1'));
    expect(el.querySelector('.acov app-img img')?.getAttribute('src')).toBe('/files/c1/card');
    expect(el.querySelector('.acov app-img img')?.getAttribute('sizes')).toBe('56px');
    expect(el.querySelector('.acov .pbtn')).not.toBeNull();
  });

  it('draws the podcast placeholder when there is no cover', () => {
    const el = render(item('podcast', null));
    expect(el.querySelector('.acov svg.ph-art path')).not.toBeNull();
  });
});
