import { describe, expect, it } from 'vitest';
import { generatePassword, passwordChecks, passwordProblem } from './password-policy';

const who = { name: 'Sara Ahmed', email: 'sara.ahmed@example.org' };

describe('password policy (doc 50 §6, mirrors the API)', () => {
  it.each([
    ['short1!', 'length'],
    ['aaaaaaaaaaaa', 'repeated_char'],
    ['my-sara.ahmed-2026', 'contains_identity'],
    ['Ahmed-is-here-77', 'contains_identity'],
    ['Password2026!', 'common'],
    ['q w e r t y-123456', 'common'],
    ['xx-darafrica-2026', 'common'],
    ['Vt7#kq2Lm9!zP', null],
  ])('%s → %s', (pw, rule) => expect(passwordProblem(pw, who)).toBe(rule));

  it('lists every rule for the checklist', () => {
    expect(passwordChecks('', who).map((c) => c.rule)).toEqual(['length', 'repeated_char', 'contains_identity', 'common']);
    expect(passwordChecks('', who).every((c) => !c.ok)).toBe(true);
  });

  it('generates 16-character passwords that pass the policy', () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword(who);
      expect(pw).toHaveLength(16);
      expect(passwordProblem(pw, who)).toBeNull();
    }
  });

  it('retries a candidate that breaks a rule', () => {
    // First draw: 32 zero bytes → "AAAA…" (repeated); then a real draw.
    let calls = 0;
    const random = (b: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> => {
      calls++;
      return calls === 1 ? b.fill(0) : crypto.getRandomValues(b);
    };
    const pw = generatePassword(who, 16, random);
    expect(calls).toBeGreaterThan(1);
    expect(passwordProblem(pw, who)).toBeNull();
  });
});
