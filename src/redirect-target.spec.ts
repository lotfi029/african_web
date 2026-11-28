import { describe, expect, it } from 'vitest';
import { isSafeRedirectTarget } from './redirect-target';

const BS = String.fromCharCode(92); // a backslash

describe('isSafeRedirectTarget (review W4)', () => {
  it.each(['/', '/ar', '/ar/news/new-slug', '/beneficiaries/x?y=1', `/a${BS}b`])('accepts the same-origin path %j', (path) => {
    expect(isSafeRedirectTarget(path)).toBe(true);
  });

  it.each([
    '//evil.com',
    `/${BS}evil.com`,
    `/${BS}/evil.com`,
    '/\t/evil.com',
    '/\n/evil.com',
    '/ar\r\nSet-Cookie: x=1',
    '/ar\u0000',
    '/ar\u007f',
    'https://evil.com',
    'evil.com',
    '',
  ])('rejects %j', (path) => {
    expect(isSafeRedirectTarget(path)).toBe(false);
  });

  it('the backslash case really is the one browsers resolve off-site', () => {
    expect(new URL(`/${BS}evil.com`, 'https://africadawah.org').host).toBe('evil.com');
  });
});
