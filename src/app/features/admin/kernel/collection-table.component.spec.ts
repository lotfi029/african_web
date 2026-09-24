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
