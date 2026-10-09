import { describe, expect, it } from 'vitest';
import { groupDocuments } from './governance.component';
import type { GovDocument } from '../../core/api-types.public';

const doc = (id: string, year: string | null): GovDocument => ({ id, year, title: `D${id}` }) as unknown as GovDocument;

// Doc 52 §1.5: by_year pages group under year headings; by_order is one list.
describe('groupDocuments', () => {
  it('groups a by_year page by year, newest first, undated last, keeping the API order inside a year', () => {
    const groups = groupDocuments([doc('1', '2023'), doc('2', '2025'), doc('3', null), doc('4', '2025'), doc('5', '2024')], 'by_year', 'بدون سنة');
    expect(groups.map((g) => g.heading)).toEqual(['2025', '2024', '2023', 'بدون سنة']);
    expect(groups[0].documents.map((d) => d.id)).toEqual(['2', '4']);
  });

  it('keeps a by_order page as one list with no heading', () => {
    const docs = [doc('1', '2020'), doc('2', null)];
    expect(groupDocuments(docs, 'by_order', 'x')).toEqual([{ year: '*', heading: null, documents: docs }]);
  });

  it('handles 0, 1 and 20 documents', () => {
    expect(groupDocuments([], 'by_year', 'x')).toEqual([]);
    expect(groupDocuments([doc('1', '2024')], 'by_year', 'x')).toHaveLength(1);
    const twenty = Array.from({ length: 20 }, (_, i) => doc(String(i), String(2000 + (i % 5))));
    const groups = groupDocuments(twenty, 'by_year', 'x');
    expect(groups.map((g) => g.heading)).toEqual(['2004', '2003', '2002', '2001', '2000']);
    expect(groups.reduce((n, g) => n + g.documents.length, 0)).toBe(20);
  });
});
