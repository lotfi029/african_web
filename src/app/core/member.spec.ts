import { describe, expect, it } from 'vitest';
import { memberInitial, telHref } from './member';

describe('memberInitial', () => {
  it.each([
    ['الدكتور عبدالرحمن بن سعد', 'ع'],
    ['محمد العتيبي', 'م'],
    ['Dr. Abdulrahman Al-Arifi', 'A'],
    ['sara', 'S'],
    ['', ''],
  ])('%s → %s', (name, initial) => expect(memberInitial(name)).toBe(initial));
});

describe('telHref', () => {
  it('keeps + and digits', () => expect(telHref('+966 (50) 123-4567')).toBe('tel:+966501234567'));
});
