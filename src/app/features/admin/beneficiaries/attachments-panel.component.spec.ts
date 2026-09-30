import { describe, expect, it, vi } from 'vitest';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AttachmentsPanelComponent, MAX_ATTACHMENTS } from './attachments-panel.component';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { AdminOverviewStore } from '../admin-overview.store';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { messageFor } from '../../../core/error-messages';
import type { AdminBeneficiaryAttachment } from '../../../core/api-types.admin';

// docs/42 §5.5: the panel's calls on the attachments sub-resource, the
// 20-attachment cap, and the two 409 messages.
function att(id: string, sortOrder: number): AdminBeneficiaryAttachment {
  return { id, postId: 'p1', assetId: 'a' + id, captionAr: null, captionEn: null, sortOrder, asset: { id: 'a' + id, publicId: 'pub' + id, kind: 'image', sizeBytes: 2048, originalName: id + '.png', altAr: 'بديل' } } as AdminBeneficiaryAttachment;
}

function setup(rows: AdminBeneficiaryAttachment[], postId: string | null = 'p1') {
  const api = {
    list: vi.fn(() => of(rows)),
    create: vi.fn(() => of({})),
    update: vi.fn(() => of({})),
    reorder: vi.fn(() => of(undefined)),
    remove: vi.fn(() => of(undefined)),
  };
  const toast = { show: vi.fn() };
  const overview = { refresh: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: AdminApiService, useValue: api },
      { provide: ToastService, useValue: toast },
      { provide: AdminOverviewStore, useValue: overview },
    ],
  });
  // The asset picker has its own service graph; it isn't what's under test.
  TestBed.overrideComponent(AttachmentsPanelComponent, { set: { imports: [DialogComponent, ImgComponent], schemas: [NO_ERRORS_SCHEMA] } });
  const fixture = TestBed.createComponent(AttachmentsPanelComponent);
  fixture.componentRef.setInput('postId', postId);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  return { fixture, panel: fixture.componentInstance, api, toast, overview, el: fixture.nativeElement as HTMLElement };
}

const PATH = 'beneficiaries/p1/attachments';

describe('AttachmentsPanelComponent', () => {
  it('asks to save first, and calls nothing, before the post has an id', () => {
    const { api, el } = setup([], null);
    expect(api.list).not.toHaveBeenCalled();
    expect(el.textContent).toContain('احفظ المنشور أولًا');
  });

  it('lists the attachments of the post, with the "n / 20" counter', () => {
    const { api, el } = setup([att('1', 0), att('2', 1)]);
    expect(api.list).toHaveBeenCalledWith(PATH);
    expect(el.querySelectorAll('.adm-att-row').length).toBe(2);
    expect(el.querySelector('.adm-att-n')?.textContent?.trim()).toBe(`2 / ${MAX_ATTACHMENTS}`);
  });

  it('attaches a picked file and refreshes', () => {
    const { panel, api, overview } = setup([]);
    panel.attach('asset-9');
    expect(api.create).toHaveBeenCalledWith(PATH, { assetId: 'asset-9' });
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(overview.refresh).toHaveBeenCalled();
  });

  it('saves a changed caption on blur, and skips an unchanged one', () => {
    const { panel, api } = setup([att('1', 0)]);
    panel.saveCaption(panel.rows()[0], 'captionAr', '  شهادة التخرج ');
    expect(api.update).toHaveBeenCalledWith(PATH, '1', { captionAr: 'شهادة التخرج' });
    panel.saveCaption(panel.rows()[0], 'captionAr', 'شهادة التخرج');
    expect(api.update).toHaveBeenCalledTimes(1);
  });

  it('reorders with POST …/reorder, swapping the two rows', () => {
    const { panel, api } = setup([att('1', 0), att('2', 1), att('3', 2)]);
    panel.move(panel.rows()[0], 1);
    expect(api.reorder).toHaveBeenCalledWith(PATH, [
      { id: '2', sortOrder: 1 },
      { id: '1', sortOrder: 2 },
      { id: '3', sortOrder: 3 },
    ]);
  });

  it('detaches only after the confirm', () => {
    const { panel, api } = setup([att('1', 0)]);
    panel.removeTarget.set(panel.rows()[0]);
    expect(api.remove).not.toHaveBeenCalled();
    panel.confirmRemove();
    expect(api.remove).toHaveBeenCalledWith(PATH, '1');
  });

  it('disables "add" at 20 attachments and refuses to attach more', () => {
    const rows = Array.from({ length: MAX_ATTACHMENTS }, (_, i) => att(String(i), i));
    const { panel, api, el } = setup(rows);
    expect(panel.full()).toBe(true);
    const add = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('إضافة'));
    expect(add?.disabled).toBe(true);
    panel.attach('another');
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each([
    ['ATTACHMENT_EXISTS', 'هذا الملف مرفق بالفعل.'],
    ['ATTACHMENT_LIMIT', 'الحد الأقصى 20 مرفقًا لكل منشور.'],
  ])('shows the %s conflict message', (code, text) => {
    const { panel, api, toast } = setup([]);
    api.create.mockReturnValueOnce(throwError(() => ({ status: 409, code, uiMessage: messageFor(code, 'ar') })));
    panel.attach('asset-1');
    expect(toast.show).toHaveBeenCalledWith(text, true);
  });
});
