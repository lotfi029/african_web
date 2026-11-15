import { describe, expect, it } from 'vitest';
import { smartLink } from './smart-link';

describe('smartLink', () => {
  it('keeps absolute http(s) URLs as external links', () => {
    expect(smartLink('https://example.org/a', 'ar')).toEqual({ href: 'https://example.org/a', external: true });
  });
  it('prefixes a bare site path with the locale', () => {
    expect(smartLink('/library/books', 'en')).toEqual({ href: '/en/library/books', external: false });
  });
  it('leaves a localised site path alone', () => {
    expect(smartLink('/ar/about#vision', 'en')).toEqual({ href: '/ar/about#vision', external: false });
  });
  it('rejects empty, protocol-relative and script values', () => {
    expect(smartLink('', 'ar')).toBeNull();
    expect(smartLink(null, 'ar')).toBeNull();
    expect(smartLink('//evil.example', 'ar')).toBeNull();
    expect(smartLink('javascript:alert(1)', 'ar')).toBeNull();
  });
  it('does not localise API file paths', () => {
    expect(smartLink('/files/abc', 'ar')).toEqual({ href: '/files/abc', external: false });
  });
});
