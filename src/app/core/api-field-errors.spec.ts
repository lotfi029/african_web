import { describe, expect, it } from 'vitest';
import { fieldErrorsFrom } from './api-field-errors';

// C5 (docs/39 P2 item 13): matches the real shape confirmed against the
// local API's global validation filter for a 400 (Zod issues on the
// problem+json body).
describe('fieldErrorsFrom', () => {
  it('collects the top-level field name from each issue\'s path', () => {
    const body = {
      issues: [
        { path: ['port'], message: 'Too big: expected number to be <=65535' },
        { path: ['fromEmail'], message: 'Invalid email address' },
      ],
    };
    expect(fieldErrorsFrom(body)).toEqual(new Set(['port', 'fromEmail']));
  });

  it('returns an empty set for a non-validation error body', () => {
    expect(fieldErrorsFrom({ code: 'FORBIDDEN' })).toEqual(new Set());
    expect(fieldErrorsFrom(null)).toEqual(new Set());
    expect(fieldErrorsFrom(undefined)).toEqual(new Set());
  });

  it('ignores an issue with no usable top-level field name', () => {
    expect(fieldErrorsFrom({ issues: [{ path: [] }, { path: [0] }] })).toEqual(new Set());
  });
});

// Doc 45 §E: a 409 that names one field (MANAGED_BY_LICENCE) marks that field.
describe('fieldErrorsFrom with a problem `field`', () => {
  it('adds the named field', () => {
    expect(fieldErrorsFrom({ code: 'MANAGED_BY_LICENCE', field: 'licenceNo' })).toEqual(new Set(['licenceNo']));
  });
});
