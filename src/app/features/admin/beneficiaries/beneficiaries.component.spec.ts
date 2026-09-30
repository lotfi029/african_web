import { describe, expect, it } from 'vitest';
import { normalizeSelects, toDraft } from './beneficiaries.component';

// docs/42 §5.5: rating is a <select> ('' | '1'..'5') because the kernel's
// number field can't clear a value; the API wants null or an integer.
// languageCode is a <select> too, '' → null.
describe('normalizeSelects', () => {
  it("maps rating '' to null", () => {
    expect(normalizeSelects({ rating: '' })['rating']).toBeNull();
  });
  it("maps rating '5' to 5", () => {
    expect(normalizeSelects({ rating: '5' })['rating']).toBe(5);
  });
  it('keeps a numeric rating and clears anything out of range', () => {
    expect(normalizeSelects({ rating: 3 })['rating']).toBe(3);
    expect(normalizeSelects({ rating: '9' })['rating']).toBeNull();
    expect(normalizeSelects({ rating: null })['rating']).toBeNull();
  });
  it("maps languageCode '' to null and keeps a code", () => {
    expect(normalizeSelects({ languageCode: '' })['languageCode']).toBeNull();
    expect(normalizeSelects({ languageCode: 'ha' })['languageCode']).toBe('ha');
  });
  it('leaves every other field alone', () => {
    expect(normalizeSelects({ titleAr: 'x', rating: '' })).toEqual({ titleAr: 'x', rating: null });
  });
});

describe('toDraft', () => {
  it("turns a stored rating/languageCode into the selects' string values", () => {
    expect(toDraft({ id: '1', rating: 4, languageCode: 'ha' })).toMatchObject({ rating: '4', languageCode: 'ha' });
    expect(toDraft({ id: '1', rating: null, languageCode: null })).toMatchObject({ rating: '', languageCode: '' });
  });
});
