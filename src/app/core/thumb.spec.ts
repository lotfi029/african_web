import { describe, expect, it } from 'vitest';
import { THUMB_RATIO, thumbFor } from './thumb';
import type { MediaAsset } from './api-types.public';

const asset = (id: string, kind: MediaAsset['kind'] = 'image') => ({ id, publicId: id, kind }) as MediaAsset;

describe('thumbFor (doc 50 §1)', () => {
  it('prefers the cover', () => {
    expect(thumbFor({ type: 'image', coverAsset: asset('c'), asset: asset('a') })?.publicId).toBe('c');
  });
  it("falls back to an image item's own image", () => {
    expect(thumbFor({ type: 'image', coverAsset: null, asset: asset('a') })?.publicId).toBe('a');
  });
  it('never uses a non-image item asset, or a non-image file', () => {
    expect(thumbFor({ type: 'audio', coverAsset: null, asset: asset('a') })).toBeNull();
    expect(thumbFor({ type: 'image', coverAsset: null, asset: asset('p', 'pdf') })).toBeNull();
  });
  it('returns null with nothing to show', () => {
    expect(thumbFor({ coverAsset: null })).toBeNull();
  });
});

describe('THUMB_RATIO', () => {
  it('matches the doc 50 table', () => {
    expect(THUMB_RATIO).toEqual({ video: '16 / 9', news: '16 / 9', audio: '1 / 1', podcast: '1 / 1', image: '4 / 3', document: '3 / 4' });
  });
});
