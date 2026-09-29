import { describe, expect, it } from 'vitest';
import { targetFor } from './nav-data';
import type { Language } from './api-types.public';

// docs/42 §5: a language chip opens that language's library, on the first
// type that has items; a language with none has no library target.
describe('targetFor', () => {
  const counts = (audio: number, video: number, podcast: number, image: number): Pick<Language, 'libraryCounts'> => ({
    libraryCounts: { audio, video, podcast, image },
  });

  it('picks audio first when it has items', () => {
    expect(targetFor(counts(3, 2, 1, 1))).toBe('audios');
  });

  it('skips empty types, in library order', () => {
    expect(targetFor(counts(0, 2, 1, 0))).toBe('videos');
    expect(targetFor(counts(0, 0, 4, 0))).toBe('podcasts');
    expect(targetFor(counts(0, 0, 0, 1))).toBe('images');
  });

  it('returns null for a language with 0 items', () => {
    expect(targetFor(counts(0, 0, 0, 0))).toBeNull();
  });

  it('returns null when the API sends no libraryCounts', () => {
    expect(targetFor({} as Pick<Language, 'libraryCounts'>)).toBeNull();
  });
});
