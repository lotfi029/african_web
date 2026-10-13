import { describe, expect, it } from 'vitest';
import type { AdminBodyMember, AdminOrgPosition } from '../../../core/api-types.admin';
import { depthOf, flattenTree, parentOptions, previewForest, resolveTone, subtreeHeight } from './org-tree';

const row = (id: string, parentId: string | null, extra: Partial<AdminOrgPosition> = {}): AdminOrgPosition => ({
  id,
  parentId,
  nameAr: `منصب ${id}`,
  nameEn: `Position ${id}`,
  tone: 'auto',
  showHolders: true,
  isPublished: true,
  sortOrder: 0,
  createdAt: '',
  updatedAt: '',
  ...extra,
});

const member = (id: string, orgPositionId: string | null, extra: Partial<AdminBodyMember> = {}) =>
  ({ id, nameAr: `عضو ${id}`, nameEn: `Member ${id}`, orgPositionId, isPublished: true, sortOrder: 0, ...extra }) as AdminBodyMember;

// 1 ─┬─ 2 ── 4
//    └─ 3        (3 sorted before 2)
const rows = [row('1', null), row('2', '1', { sortOrder: 2 }), row('3', '1', { sortOrder: 1 }), row('4', '2')];

describe('org-tree (018)', () => {
  it('flattens depth-first with siblings in sort order', () => {
    expect(flattenTree(rows).map(({ row, depth }) => [row.id, depth])).toEqual([
      ['1', 0],
      ['3', 1],
      ['2', 1],
      ['4', 2],
    ]);
  });

  it('shows a row whose parent is missing at the top level', () => {
    expect(flattenTree([row('9', '404')]).map(({ depth }) => depth)).toEqual([0]);
  });

  it('offers every position but the edited one and its sub-positions, indented', () => {
    expect(parentOptions(rows, '2', 'ar')).toEqual([
      { value: '1', label: 'منصب 1' },
      { value: '3', label: '— منصب 3' },
    ]);
    expect(parentOptions(rows, null, 'ar').map((o) => o.value)).toEqual(['1', '3', '2', '4']);
  });

  it('measures depth and subtree height', () => {
    expect(depthOf(rows, '4')).toBe(2);
    expect(depthOf(rows, '404')).toBe(-1);
    expect(subtreeHeight(rows, '1')).toBe(3);
    expect(subtreeHeight(rows, '4')).toBe(1);
  });

  it('builds the preview with the API rules', () => {
    const forest = previewForest(
      [...rows, row('5', '1', { isPublished: false }), row('6', '5'), row('7', null, { showHolders: false })],
      [member('10', '3'), member('11', '3', { isPublished: false }), member('12', '7')],
      'en',
    );
    expect(forest.map((n) => n.id)).toEqual(['1', '7']); // 5 (and 6 under it) hidden
    expect(forest[0].children.map((n) => [n.id, n.tone])).toEqual([
      ['3', 'sky'],
      ['2', 'sky'],
    ]);
    expect(forest[0].children[0].holders).toEqual([{ id: '10', name: 'Member 10' }]);
    expect(forest[0].children[1].children[0]).toMatchObject({ id: '4', tone: 'green', name: 'Position 4' });
    expect(forest[1].holders).toEqual([]);
  });

  it('resolves auto tones by depth and keeps an explicit one', () => {
    expect([0, 1, 2, 3, 4].map((d) => resolveTone('auto', d))).toEqual(['neutral', 'sky', 'green', 'brand', 'brand']);
    expect(resolveTone('green', 0)).toBe('green');
  });
});
