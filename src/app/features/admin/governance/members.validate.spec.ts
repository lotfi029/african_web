import { describe, expect, it } from 'vitest';
import { validateMember } from './members.component';

const a = { fBody: 'الهيئة', req: 'مطلوب', badPhone: 'هاتف', badEmail: 'بريد' };

describe('validateMember (doc 50 §3.4, API rules from doc 49 §3.2)', () => {
  it('needs a body', () => expect(validateMember({}, a)).toEqual({ field: 'bodyId', message: 'الهيئة — مطلوب' }));
  it.each(['+966 50 123 4567', '(011) 123-4567', '00966501234567', ''])('accepts phone %j', (phone) => {
    expect(validateMember({ bodyId: '1', phone }, a)).toBeNull();
  });
  it.each(['12345', 'phone 123456', '+966-50-123-4567-89012345678901234'])('rejects phone %j', (phone) => {
    expect(validateMember({ bodyId: '1', phone }, a)).toEqual({ field: 'phone', message: 'هاتف' });
  });
  it('checks the email shape', () => {
    expect(validateMember({ bodyId: '1', email: 'a@b.org' }, a)).toBeNull();
    expect(validateMember({ bodyId: '1', email: 'not-an-email' }, a)).toEqual({ field: 'email', message: 'بريد' });
  });
});
