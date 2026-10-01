import { describe, expect, it } from 'vitest';
import { validateChannel } from './contact.component';

const m = { chPhone: 'phone', chWhatsapp: 'wa', chEmail: 'email', chUrl: 'url' };

describe('validateChannel (doc 50 §5.2, API rules doc 49 §4.3)', () => {
  it('phone: digits, spaces, + ( ) -', () => {
    expect(validateChannel({ type: 'phone', value: '056 168 0733' }, m)).toBeNull();
    expect(validateChannel({ type: 'phone', value: 'call us' }, m)).toEqual({ field: 'value', message: 'phone' });
  });
  it('whatsapp: international form only', () => {
    expect(validateChannel({ type: 'whatsapp', value: '+966 56 168 0733' }, m)).toBeNull();
    expect(validateChannel({ type: 'whatsapp', value: '00966561680733' }, m)).toBeNull();
    expect(validateChannel({ type: 'whatsapp', value: '0561680733' }, m)).toEqual({ field: 'value', message: 'wa' });
  });
  it('email', () => {
    expect(validateChannel({ type: 'email', value: 'info@homeafrican.com' }, m)).toBeNull();
    expect(validateChannel({ type: 'email', value: 'info@' }, m)).toEqual({ field: 'value', message: 'email' });
  });
  it('social needs a web link', () => {
    expect(validateChannel({ type: 'social', url: 'https://x.com/a' }, m)).toBeNull();
    expect(validateChannel({ type: 'social', url: '' }, m)).toEqual({ field: 'url', message: 'url' });
    expect(validateChannel({ type: 'social', url: 'javascript:alert(1)' }, m)).toEqual({ field: 'url', message: 'url' });
  });
  it('address and hours take free text', () => {
    expect(validateChannel({ type: 'address', value: 'الرياض' }, m)).toBeNull();
  });
});
