import { afterEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminLicencesComponent } from './licences.component';
import type { AdminLicence } from '../../../core/api-types.admin';

// Doc 46 F4/F5: «اجعله الأساسي» and the locked primary row.
function licence(id: string, isPrimary: boolean): AdminLicence {
  return { id, titleAr: 'ترخيص ' + id, titleEn: null, number: '10' + id, issuerAr: null, issuerEn: null, issuedOn: null, expiresOn: null, assetId: null, isPrimary, isPublished: true, sortOrder: Number(id), createdAt: '', updatedAt: '' };
}

describe('AdminLicencesComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('offers "make primary" on other rows, and disables Delete on the primary with the reason', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(AdminLicencesComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.match((r) => r.url === '/api/v1/admin/media').forEach((r) => r.flush({ data: [], total: 0, page: 1, limit: 100 }));
    http.expectOne((r) => r.url === '/api/v1/admin/licences').flush({ data: [licence('1', true), licence('2', false)], total: 2, page: 1, limit: 100 });
    fixture.detectChanges();

    const rows = [...fixture.nativeElement.querySelectorAll('table.tbl tbody tr')] as HTMLElement[];
    const buttons = (row: HTMLElement) => [...row.querySelectorAll('button')].map((b) => b.textContent!.trim());
    expect(buttons(rows[0])).not.toContain('اجعله الأساسي');
    expect(buttons(rows[1])).toContain('اجعله الأساسي');
    expect(rows[0].querySelector('.adm-badge')?.textContent).toBe('أساسي');

    const del = [...rows[0].querySelectorAll('button')].find((b) => b.textContent!.trim() === 'حذف')!;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toContain('الترخيص الأساسي');
    const del2 = [...rows[1].querySelectorAll('button')].find((b) => b.textContent!.trim() === 'حذف')!;
    expect(del2.disabled).toBe(false);

    [...rows[1].querySelectorAll('button')].find((b) => b.textContent!.trim() === 'اجعله الأساسي')!.click();
    const req = http.expectOne('/api/v1/admin/licences/2/primary');
    expect(req.request.method).toBe('PATCH');
    req.flush(licence('2', true));
    http.expectOne((r) => r.url === '/api/v1/admin/licences').flush({ data: [], total: 0, page: 1, limit: 100 });
  });
});
