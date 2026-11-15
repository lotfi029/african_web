import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InlineEditorComponent } from './inline-editor.component';
import { AdminApiService } from '../../../core/admin-api.service';
import type { FieldDef } from './collection-config';

// B3 (docs/39 P1 item 7): closing the editor with ×, the backdrop, Escape
// or إلغاء used to discard edits silently. stableStringify's own
// normalisation rules are covered in core/dirty-check.spec.ts (it moved
// there in C5, docs/39 P2 item 13, to be shared with the two long forms);
// these cover this component's own dirty/confirm/save-clears-it flow.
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

  it('keeps typed values when the same record is handed in again (e.g. a cover refresh)', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('title', 'Typed');
    fixture.componentRef.setInput('draftInput', { id: '1', title: 'Original', coverAssetId: '9' });
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()['title']).toBe('Typed');
    expect(fixture.componentInstance.draft()['coverAssetId']).toBe('9');
    expect(fixture.componentInstance.dirty()).toBe(true);
  });

  it('starts fresh when a different record is opened', () => {
    const { fixture } = setup();
    fixture.componentInstance.set('title', 'Typed');
    fixture.componentRef.setInput('draftInput', { id: '2', title: 'Other' });
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()['title']).toBe('Other');
    expect(fixture.componentInstance.dirty()).toBe(false);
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

  // docs/42 §5.5: `saved` carries the API's response (the saved row), so a
  // screen can keep a brand-new row open after its first save.
  it('saved emits the saved row from the API', () => {
    const { fixture, api } = setup();
    const row = { id: '1', title: 'Changed', slug: 'changed' };
    (api.update as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce(of(row));
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentInstance.set('title', 'Changed');
    fixture.componentInstance.submit();

    expect(savedSpy).toHaveBeenCalledWith(row);
  });
});

// AFRICA-FIX H6: a value over its API limit never reaches the API, and an API
// 400 says which field and why (too_big under the field, unknown keys at the foot).
describe('InlineEditorComponent length limits and API issues', () => {
  function setup(updateImpl: () => unknown = () => of({})) {
    const api = {
      list: vi.fn().mockReturnValue(of({ data: [] })),
      create: vi.fn().mockImplementation(updateImpl),
      update: vi.fn().mockImplementation(updateImpl),
    } as unknown as AdminApiService;
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    const fixture = TestBed.createComponent(InlineEditorComponent);
    const fields: FieldDef[] = [
      { name: 'nameAr', label: 'Name', kind: 'text', maxLength: 10 },
      { name: 'briefAr', label: 'Brief', kind: 'textarea', maxLength: 5 },
      { name: 'excerptAr', label: 'Excerpt', kind: 'textarea', maxLength: 3, maxAdvisory: true },
    ];
    fixture.componentRef.setInput('collection', 'partners');
    fixture.componentRef.setInput('fields', fields);
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('draftInput', { id: '1', nameAr: 'ok', briefAr: '', excerptAr: '' });
    fixture.detectChanges();
    return { fixture, api };
  }

  it('refuses a value over maxLength before sending anything, with the limit under the field', () => {
    const { fixture, api } = setup();
    const c = fixture.componentInstance;
    c.set('briefAr', 'abcdefg');
    c.submit();
    expect(api.update).not.toHaveBeenCalled();
    expect(c.fieldErrors().has('briefAr')).toBe(true);
    expect(c.fieldMessages()['briefAr']).toMatch(/5/);
    expect(c.fieldMessages()['briefAr']).toMatch(/7/);
  });

  it('counts the trimmed value, as the API does', () => {
    const { fixture, api } = setup();
    const c = fixture.componentInstance;
    c.set('briefAr', '  abc  ');
    c.submit();
    expect(api.update).toHaveBeenCalledOnce();
  });

  it('never refuses an advisory limit', () => {
    const { fixture, api } = setup();
    const c = fixture.componentInstance;
    c.set('excerptAr', 'longer than three');
    c.submit();
    expect(api.update).toHaveBeenCalledOnce();
  });

  it('pins an API too_big under its field and lists unknown keys at the foot', async () => {
    const { throwError } = await import('rxjs');
    const err = {
      status: 400,
      code: 'VALIDATION_FAILED',
      uiMessage: 'invalid',
      error: {
        code: 'VALIDATION_FAILED',
        issues: [
          { code: 'too_big', maximum: 255, path: ['nameAr'] },
          { code: 'unrecognized_keys', keys: ['slug', 'showOnHome'], path: [] },
        ],
      },
    };
    const { fixture } = setup(() => throwError(() => err));
    const c = fixture.componentInstance;
    c.submit();
    expect(c.fieldMessages()['nameAr']).toMatch(/255/);
    expect(c.formNotes().length).toBe(1);
    expect(c.formNotes()[0]).toContain('slug');
    expect(c.formNotes()[0]).toContain('showOnHome');
  });
});
