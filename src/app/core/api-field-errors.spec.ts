import { describe, expect, it } from 'vitest';
import { apiLength, fieldErrorsFrom, issueReport } from './api-field-errors';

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

// AFRICA-FIX H6: the real issue shapes, captured from the API's 400s.
describe('issueReport', () => {
  const t = { tooLong: (max: number) => `max ${max}`, unknownKeys: (keys: string[]) => `unknown ${keys.join(',')}`, invalidNamed: (n: string) => `bad ${n}` };
  const form = new Set(['nameAr', 'briefAr']);

  it('pins too_big under its field with the limit', () => {
    const body = { issues: [{ origin: 'string', code: 'too_big', maximum: 600, inclusive: true, path: ['briefAr'], message: 'Too big' }] };
    expect(issueReport(body, form, t)).toEqual({ fields: { briefAr: 'max 600' }, form: [] });
  });

  it('puts unrecognized_keys at the foot, naming the keys', () => {
    const body = { issues: [{ code: 'unrecognized_keys', keys: ['slug', 'showOnHome'], path: [], message: 'Unrecognized keys' }] };
    expect(issueReport(body, form, t)).toEqual({ fields: {}, form: ['unknown slug,showOnHome'] });
  });

  it('puts an issue on a field the form lacks at the foot', () => {
    const body = { issues: [{ code: 'invalid_type', path: ['heroTitleAr'] }, { code: 'custom', path: [] }] };
    expect(issueReport(body, form, t).form).toEqual(['bad heroTitleAr', 'bad —']);
  });

  it('leaves other issues on a form field to the generic line', () => {
    const body = { issues: [{ code: 'invalid_string', path: ['nameAr'] }] };
    expect(issueReport(body, form, t)).toEqual({ fields: {}, form: [] });
  });

  it('is empty for a non-validation body', () => {
    expect(issueReport({ code: 'FORBIDDEN' }, form, t)).toEqual({ fields: {}, form: [] });
  });
});

describe('apiLength', () => {
  it('counts the trimmed value in UTF-16 units, as Zod does', () => {
    expect(apiLength('  abc  ')).toBe(3);
    expect(apiLength('😀')).toBe(2);
    expect(apiLength(null)).toBe(0);
  });
});
