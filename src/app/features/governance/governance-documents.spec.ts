import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { GovernanceComponent, groupDocuments, latestDocumentYear } from './governance.component';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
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

// Plan §7.2: by_order → numbered register, by_year → year timeline, a
// title search with Arabic folding, head chips and View/Download buttons.
const asset = (id: string) => ({ publicId: `p${id}`, kind: 'pdf', sizeBytes: 343886, previewReady: false });
const gdoc = (id: string, title: string, year: string | null, withAsset = true, effectiveOn: string | null = null): GovDocument =>
  ({ id, title, year, version: null, effectiveOn, asset: withAsset ? asset(id) : null, downloadCount: 0, sortOrder: Number(id) }) as unknown as GovDocument;

function renderDocs(layout: 'by_year' | 'by_order', documents: GovDocument[]) {
  const response = { category: { id: '7', slug: 'regulations', name: 'اللوائح', layout }, documents, total: documents.length, page: 1, limit: 100 };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeoService, useValue: { set: () => undefined } },
      { provide: ApiService, useValue: { get: () => of(response), fileUrl: (id: string, v: string) => `/files/${id}/${v}` } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ sub: 'regulations' })), queryParamMap: of(convertToParamMap({})), data: of({ home: null }) } },
    ],
  });
  const fixture = TestBed.createComponent(GovernanceComponent);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const search = (q: string) => {
    const input = el.querySelector<HTMLInputElement>('input.gov-q')!;
    input.value = q;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  return { el, search };
}

describe('GovernanceComponent documents (plan §7.2)', () => {
  // W6 (design B): document cards instead of register rows.
  it('renders a by_order category as one grid of cards with View and Download', () => {
    const { el } = renderDocs('by_order', [gdoc('1', 'لائحة أ', null), gdoc('2', 'لائحة ب', '2024'), gdoc('3', 'لائحة ج', null, false)]);
    const cards = Array.from(el.querySelectorAll('.doc-cards > .doc-card'));
    expect(cards).toHaveLength(3);
    expect(el.querySelectorAll('.doc-cards')).toHaveLength(1);
    expect(el.querySelector('.doc-yr')).toBeNull();
    expect(el.querySelector('.reg, .tl, .rrow')).toBeNull();
    expect(cards[0].querySelector('.doc-card-title')?.textContent?.trim()).toBe('لائحة أ');
    expect(cards[0].querySelector('.doc-card-tag')?.textContent?.trim()).toBe('اللوائح');
    const view = cards[0].querySelector<HTMLAnchorElement>('.doc-card-actions a.btn-ghost')!;
    expect(view.getAttribute('href')).toBe('/files/p1?inline=1');
    expect(view.getAttribute('target')).toBe('_blank');
    expect(view.getAttribute('rel')).toBe('noopener');
    const dl = cards[0].querySelector<HTMLAnchorElement>('.doc-card-actions a.doc-dl')!;
    expect(dl.getAttribute('href')).toBe(`/files/p1?download=1&name=${encodeURIComponent('لائحة أ')}`);
    expect(dl.textContent).toContain('تحميل');
    // No preview yet: the cover is the PDF placeholder, not a broken image.
    expect(cards[0].querySelector('.doc-card-cover img')).toBeNull();
    expect(cards[0].querySelector('.doc-card-cover app-thumb-fallback')).not.toBeNull();
    // A pending document (no file yet) stays in the grid, dimmed, without buttons.
    expect(cards[2].classList).toContain('pending');
    expect(cards[2].querySelector('.doc-card-actions')).toBeNull();
    expect(cards[2].querySelector('.doc-card-ic')).not.toBeNull();
  });

  it('shows the first page as the cover once the PDF has a preview', () => {
    const withPreview = gdoc('1', 'لائحة', null);
    (withPreview.asset as { previewReady: boolean }).previewReady = true;
    const { el } = renderDocs('by_order', [withPreview]);
    expect(el.querySelector('.doc-card-cover img')?.getAttribute('src')).toBe('/files/p1/card');
  });

  it('groups a by_year category into year sections of cards, newest first, undated last, with counts', () => {
    const { el } = renderDocs('by_year', [gdoc('1', 'تقرير 2023', '2023'), gdoc('2', 'تقرير 2025', '2025'), gdoc('3', 'تقرير 2025 ب', '2025'), gdoc('4', 'بلا سنة', null)]);
    expect(Array.from(el.querySelectorAll('.doc-yr h2')).map((h) => h.textContent?.trim())).toEqual(['2025', '2023', 'بدون سنة']);
    expect(Array.from(el.querySelectorAll('.doc-yr span')).map((h) => h.textContent?.trim())).toEqual(['2 وثيقة', '1 وثيقة', '1 وثيقة']);
    expect(el.querySelectorAll('.doc-yr-grp .doc-card')).toHaveLength(4);
  });

  it('puts the category name in the search box', () => {
    const { el } = renderDocs('by_order', [gdoc('1', 'أ', null)]);
    expect(el.querySelector('input.gov-q')?.getAttribute('placeholder')).toBe('ابحث في اللوائح…');
    expect(el.querySelector('input.gov-q')?.getAttribute('aria-label')).toBe('ابحث في الوثائق');
  });

  it('shows the head chips: document count, latest year, PDF format', () => {
    const { el } = renderDocs('by_order', [gdoc('1', 'أ', '2022'), gdoc('2', 'ب', null, true, '2024-03-01')]);
    const chips = Array.from(el.querySelectorAll('.ph-chips li')).map((c) => c.textContent!.replace(/\s+/g, ' ').trim());
    expect(chips).toEqual(['عدد الوثائق: 2', 'آخر تحديث: 2024', 'صيغة PDF']);
  });

  it('omits the year chip when no document has a year', () => {
    const { el } = renderDocs('by_order', [gdoc('1', 'أ', null)]);
    expect(el.querySelectorAll('.ph-chips li')).toHaveLength(2);
  });

  it('filters by title with Arabic folding, and shows a no-match state', () => {
    const { el, search } = renderDocs('by_order', [gdoc('1', 'لائحة الموارد البشرية', null), gdoc('2', 'لائحة الأعضاء', null)]);
    search('الاعضاء');
    const cards = Array.from(el.querySelectorAll('.doc-card'));
    expect(cards).toHaveLength(1);
    expect(cards[0].querySelector('.doc-card-title')?.textContent?.trim()).toBe('لائحة الأعضاء');
    search('غير موجود');
    expect(el.querySelector('.doc-cards')).toBeNull();
    expect(el.querySelector('app-empty-state')?.textContent).toContain('لا توجد وثائق تطابق البحث');
  });

  it('keeps the plain empty state (and no search box or chips) for a category with no documents', () => {
    const { el } = renderDocs('by_order', []);
    expect(el.querySelector('input.gov-q')).toBeNull();
    expect(el.querySelector('.ph-chips')).toBeNull();
    expect(el.querySelector('app-empty-state')?.textContent).toContain('لا توجد وثائق منشورة بعد.');
  });
});

describe('latestDocumentYear', () => {
  it('takes the newest of year and effectiveOn, or null', () => {
    expect(latestDocumentYear([gdoc('1', 'a', '2021'), gdoc('2', 'b', null, true, '2023-05-01')])).toBe(2023);
    expect(latestDocumentYear([gdoc('1', 'a', null)])).toBeNull();
  });
});
