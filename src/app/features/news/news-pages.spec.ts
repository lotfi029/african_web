import { describe, expect, it } from 'vitest';
import { newsListPath, pageList, parsePage } from './news-pages';

describe('parsePage', () => {
  it.each([
    [null, 1],
    ['', 1],
    ['0', 1],
    ['-2', 1],
    ['abc', 1],
    ['2.5', 1],
    ['3', 3],
  ])('%s → %s', (raw, n) => expect(parsePage(raw)).toBe(n));
});

describe('pageList', () => {
  it('lists every page up to 7', () => expect(pageList(2, 3)).toEqual([1, 2, 3]));
  it('windows around the current page with gaps', () => {
    expect(pageList(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageList(1, 10)).toEqual([1, 2, null, 10]);
    expect(pageList(10, 10)).toEqual([1, null, 9, 10]);
  });
});

describe('newsListPath', () => {
  it('drops ?page=1', () => {
    expect(newsListPath(1)).toBe('/news');
    expect(newsListPath(3)).toBe('/news?page=3');
  });
});
