import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CollectionTableComponent } from './collection-table.component';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import type { ColumnDef, KernelRow } from './collection-config';

interface Row extends KernelRow {
  title: string;
}

function columns(): ColumnDef<Row>[] {
  return [{ label: 'Title', value: (r) => r.title, isPrimary: true }];
}

// B2 (docs/39 P1 item 6): the publish pill used to call the API on a
// single click, no confirmation, no way back. These lock in the switch's
// undo path -- the row's *previous* value survives to the toast's action
// regardless of what the row looks like by the time it's clicked.
describe('CollectionTableComponent publish toggle', () => {
  function setup(rows: Row[]) {
    const publish = vi.fn().mockReturnValue(of({}));
    const api = { publish } as unknown as AdminApiService;

    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    const toast = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(CollectionTableComponent<Row>);
    fixture.componentRef.setInput('collection', 'news');
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('columns', columns());
    fixture.componentRef.setInput('publishable', true);
    fixture.detectChanges();

    return { fixture, publish, toast };
  }

  it('publishing a draft calls api.publish(id, true) and shows an undo action', () => {
    const { fixture, publish, toast } = setup([{ id: '1', title: 'A', isPublished: false }]);

    fixture.componentInstance.togglePublish(fixture.componentInstance.rows()[0]);

    expect(publish).toHaveBeenCalledWith('news', '1', true);
    expect(toast.message()).toBe('نُشر');
    expect(toast.action()).not.toBeNull();
    expect(toast.action()?.label).toBe('تراجع');
  });

  it('unpublishing calls api.publish(id, false) and shows the matching message', () => {
    const { fixture, publish, toast } = setup([{ id: '1', title: 'A', isPublished: true }]);

    fixture.componentInstance.togglePublish(fixture.componentInstance.rows()[0]);

    expect(publish).toHaveBeenCalledWith('news', '1', false);
    expect(toast.message()).toBe('أُعيد إلى المسودة');
  });

  it('the undo action re-sends the previous value and emits changed, even after the row itself has since changed', () => {
    const { fixture, publish, toast } = setup([{ id: '1', title: 'A', isPublished: false }]);
    const changedSpy = vi.fn();
    fixture.componentInstance.changed.subscribe(changedSpy);

    fixture.componentInstance.togglePublish(fixture.componentInstance.rows()[0]);
    publish.mockClear();

    toast.action()?.run();

    expect(publish).toHaveBeenCalledWith('news', '1', false);
    expect(changedSpy).toHaveBeenCalled();
  });

  it('ignores a second click while the first toggle is still in flight', () => {
    const publish = vi.fn().mockReturnValue(of({})); // synchronous `of` resolves before the guard would matter in a real app, so assert the guard directly
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: { publish } as unknown as AdminApiService }] });
    const fixture = TestBed.createComponent(CollectionTableComponent<Row>);
    fixture.componentRef.setInput('collection', 'news');
    fixture.componentRef.setInput('rows', [{ id: '1', title: 'A', isPublished: false }]);
    fixture.componentRef.setInput('columns', columns());
    fixture.componentRef.setInput('publishable', true);
    fixture.detectChanges();

    const row = fixture.componentInstance.rows()[0];
    fixture.componentInstance.busy.set(new Set(['1']));
    fixture.componentInstance.togglePublish(row);

    expect(publish).not.toHaveBeenCalled();
  });
});

// C4 (docs/39 P2 item 12): search box, published/draft filter, count, and
// reorder disabled while any filter is active.
describe('CollectionTableComponent search, filter and count', () => {
  function setup(rows: Row[], opts: { publishable?: boolean; sortable?: boolean; total?: number } = {}) {
    const api = { reorder: vi.fn().mockReturnValue(of(undefined)) } as unknown as AdminApiService;
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    const fixture = TestBed.createComponent(CollectionTableComponent<Row>);
    fixture.componentRef.setInput('collection', 'news');
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('columns', columns());
    fixture.componentRef.setInput('publishable', opts.publishable ?? false);
    fixture.componentRef.setInput('sortable', opts.sortable ?? false);
    if (opts.total !== undefined) fixture.componentRef.setInput('total', opts.total);
    fixture.detectChanges();
    return { fixture, api };
  }

  it('search matches the primary column, ignoring Arabic diacritics and alef/hamza variants', () => {
    const { fixture } = setup([
      { id: '1', title: 'أحمد الشيخ' },
      { id: '2', title: 'محمد علي' },
    ]);

    fixture.componentInstance.query.set('احمد');

    expect(fixture.componentInstance.visibleRows().map((r) => r.id)).toEqual(['1']);
  });

  it('an empty query matches every row', () => {
    const { fixture } = setup([{ id: '1', title: 'A' }, { id: '2', title: 'B' }]);
    fixture.componentInstance.query.set('  ');
    expect(fixture.componentInstance.visibleRows()).toHaveLength(2);
  });

  it('the published/draft filter only applies when the collection is publishable', () => {
    const { fixture } = setup(
      [
        { id: '1', title: 'A', isPublished: true },
        { id: '2', title: 'B', isPublished: false },
      ],
      { publishable: true },
    );

    fixture.componentInstance.statusFilter.set('pub');
    expect(fixture.componentInstance.visibleRows().map((r) => r.id)).toEqual(['1']);

    fixture.componentInstance.statusFilter.set('draft');
    expect(fixture.componentInstance.visibleRows().map((r) => r.id)).toEqual(['2']);
  });

  it('search and the status filter combine (both must match)', () => {
    const { fixture } = setup(
      [
        { id: '1', title: 'أحمد', isPublished: true },
        { id: '2', title: 'أحمد', isPublished: false },
      ],
      { publishable: true },
    );

    fixture.componentInstance.query.set('احمد');
    fixture.componentInstance.statusFilter.set('pub');

    expect(fixture.componentInstance.visibleRows().map((r) => r.id)).toEqual(['1']);
  });

  it('the count reflects the visible (filtered) rows, with correct Arabic pluralisation', () => {
    const { fixture } = setup([{ id: '1', title: 'A' }, { id: '2', title: 'B' }]);
    expect(fixture.componentInstance.countLabel()).toBe('عنصران');

    fixture.componentInstance.query.set('A');
    expect(fixture.componentInstance.countLabel()).toBe('عنصر واحد');
  });

  it('shows a truncation note only when total exceeds the loaded rows', () => {
    const { fixture } = setup([{ id: '1', title: 'A' }], { total: 5 });
    expect(fixture.componentInstance.truncationNote()).toContain('1');
    expect(fixture.componentInstance.truncationNote()).toContain('5');
  });

  it('shows no truncation note when total matches the loaded rows', () => {
    const { fixture } = setup([{ id: '1', title: 'A' }], { total: 1 });
    expect(fixture.componentInstance.truncationNote()).toBeNull();
  });

  it('shows no truncation note when total is not passed at all', () => {
    const { fixture } = setup([{ id: '1', title: 'A' }]);
    expect(fixture.componentInstance.truncationNote()).toBeNull();
  });

  it('disables reorder and skips the API call while a filter is active', () => {
    const { fixture, api } = setup(
      [
        { id: '1', title: 'A', sortOrder: 1 },
        { id: '2', title: 'B', sortOrder: 2 },
      ],
      { sortable: true },
    );
    fixture.componentInstance.query.set('A');

    expect(fixture.componentInstance.filterActive()).toBe(true);
    fixture.componentInstance.move(fixture.componentInstance.rows()[0], 1);

    expect(api.reorder).not.toHaveBeenCalled();
  });

  it('reorder works normally once the filter is cleared', () => {
    const { fixture, api } = setup(
      [
        { id: '1', title: 'A', sortOrder: 1 },
        { id: '2', title: 'B', sortOrder: 2 },
      ],
      { sortable: true },
    );
    fixture.componentInstance.query.set('A');
    fixture.componentInstance.query.set('');

    fixture.componentInstance.move(fixture.componentInstance.rows()[0], 1);

    expect(api.reorder).toHaveBeenCalledOnce();
  });
});
