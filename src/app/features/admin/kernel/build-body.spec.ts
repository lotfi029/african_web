import { describe, expect, it } from 'vitest';
import { buildBody, type FieldDef } from './collection-config';

const fields: FieldDef[] = [
  { name: 'nameAr', label: 'n', kind: 'text' },
  { name: 'bodyAr', label: 'b', kind: 'markdown' },
  { name: 'sortOrder', label: 's', kind: 'number' },
];

describe('buildBody (AFRICA-PERF-2.6)', () => {
  it('on an edit, leaves out a field the draft never had instead of sending null', () => {
    const body = buildBody({ id: '1', nameAr: 'x' }, fields, { partial: true });
    expect('bodyAr' in body).toBe(false);
    expect(body['nameAr']).toBe('x');
  });

  it('still clears a field the editor emptied', () => {
    expect(buildBody({ id: '1', nameAr: 'x', bodyAr: '' }, fields, { partial: true })['bodyAr']).toBeNull();
  });

  it('on a create, sends every field as before', () => {
    expect(buildBody({ nameAr: 'x' }, fields)).toEqual({ nameAr: 'x', bodyAr: null, sortOrder: undefined });
  });
});
