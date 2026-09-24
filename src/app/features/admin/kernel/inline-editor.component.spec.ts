import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InlineEditorComponent, stableStringify } from './inline-editor.component';
import { AdminApiService } from '../../../core/admin-api.service';
import type { FieldDef } from './collection-config';

// B3 (docs/39 P1 item 7): closing the editor with ×, the backdrop, Escape
// or إلغاء used to discard edits silently. These lock in stableStringify's
// own normalisation rules, and the dirty/confirm/save-clears-it flow.
describe('stableStringify', () => {
  it('is independent of key order', () => {
    expect(stableStringify({ a: 1, b: 2 })).toBe(stableStringify({ b: 2, a: 1 }));
  });

  it('treats "", null and undefined as the same "nothing here" value', () => {
    expect(stableStringify({ a: '' })).toBe(stableStringify({ a: null }));
    expect(stableStringify({ a: undefined })).toBe(stableStringify({ a: null }));
  });

  it('still distinguishes a real change from a no-op one', () => {
    expect(stableStringify({ a: 'x' })).not.toBe(stableStringify({ a: 'y' }));
  });

  it('normalises nested objects and arrays too', () => {
    expect(stableStringify({ a: { y: 2, x: 1 } })).toBe(stableStringify({ a: { x: 1, y: 2 } }));
  });
});

describe('InlineEditorComponent dirty tracking', () => {
  function setup() {
    const api = {
      list: vi.fn().mockReturnValue(of({ data: [] })),
      create: vi.fn().mockReturnValue(of({})),
      update: vi.fn().mockReturnValue(of({})),
    } as unknown as AdminApiService;
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });

    const fixture = TestBed.createComponent(InlineEditorComponent);
    const fields: FieldDef[] = [{ name: 'title', label: 'Title', kind: 'text' }];
    fixture.componentRef.setInput('collection', 'news');
    fixture.componentRef.setInput('fields', fields);
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('draftInput', { id: '1', title: 'Original' });
    fixture.detectChanges();

    return { fixture, api };
  }

  it('is not dirty right after opening, with no edits', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('becomes dirty once a field changes', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('title', 'Changed');
    expect(fixture.componentInstance.dirty()).toBe(true);
  });

  it('is not dirty again if the field is edited back to its original value', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('title', 'Changed');
    fixture.componentInstance.set('title', 'Original');
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('requestClose() emits cancelled directly when not dirty', () => {
    const { fixture } = setup();
    const cancelledSpy = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelledSpy);

    fixture.componentInstance.requestClose();

    expect(cancelledSpy).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.confirmDiscardOpen()).toBe(false);
  });

  it('requestClose() opens the confirm dialog instead of closing when dirty', () => {
    const { fixture } = setup();
    const cancelledSpy = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelledSpy);
    fixture.componentInstance.set('title', 'Changed');

    fixture.componentInstance.requestClose();

    expect(cancelledSpy).not.toHaveBeenCalled();
    expect(fixture.componentInstance.confirmDiscardOpen()).toBe(true);
  });

  it('discardConfirmed() emits cancelled and clears the dirty state', () => {
    const { fixture } = setup();
    const cancelledSpy = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelledSpy);
    fixture.componentInstance.set('title', 'Changed');
    fixture.componentInstance.requestClose();

    fixture.componentInstance.discardConfirmed();

    expect(cancelledSpy).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.confirmDiscardOpen()).toBe(false);
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('a successful save clears the dirty state', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('title', 'Changed');
    expect(fixture.componentInstance.dirty()).toBe(true);

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('onBeforeUnload prevents the default only while dirty', () => {
    const { fixture } = setup();
    const cleanEvent = { preventDefault: vi.fn(), returnValue: '' } as unknown as BeforeUnloadEvent;
    fixture.componentInstance.onBeforeUnload(cleanEvent);
    expect(cleanEvent.preventDefault).not.toHaveBeenCalled();

    fixture.componentInstance.set('title', 'Changed');
    const dirtyEvent = { preventDefault: vi.fn(), returnValue: '' } as unknown as BeforeUnloadEvent;
    fixture.componentInstance.onBeforeUnload(dirtyEvent);
    expect(dirtyEvent.preventDefault).toHaveBeenCalledOnce();
  });
});
