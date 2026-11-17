import { describe, expect, it, vi } from 'vitest';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { KERNEL_WRITE_FIELDS } from '../../../../../scripts/contract-manifest.mjs';
import { AdminApiService } from '../../../core/admin-api.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import type { FieldDef } from './collection-config';
import { AdminPartnersComponent } from '../home/partners.component';
import { AdminNewsComponent } from '../home/news.component';
import { AdminProductsComponent } from '../home/products.component';
import { AdminStatsComponent } from '../home/stats.component';
import { AdminAboutComponent } from '../home/about.component';
import { AdminFeaturesComponent } from '../home/features.component';
import { AdminContactComponent } from '../home/contact.component';
import { AdminMembersComponent } from '../governance/members.component';
import { AdminMeetingsComponent } from '../governance/meetings.component';
import { AdminBodyComponent } from '../governance/body.component';
import { AdminDocumentsScreenComponent } from '../governance/documents-screen.component';
import { DOC_KEYS, ITEM_KEYS } from '../library/library-admin';
import { AdminLicencesComponent } from '../licences/licences.component';
import { AdminBeneficiariesComponent } from '../beneficiaries/beneficiaries.component';
import { AdminGateComponent } from '../settings/gate.component';
import { AdminOrgChartComponent } from '../org-chart/org-chart-admin.component';

// AFRICA-FIX H4: every field a kernel screen's form sends must be listed in
// scripts/contract-manifest.mjs, because that list is what CI checks against
// the API's main (scripts/check-contract-spec.mjs). A new form field that
// isn't in the manifest fails here, before it can ship ahead of its API.
const SCREENS: [string, Type<unknown>][] = [
  ['partners', AdminPartnersComponent],
  ['news', AdminNewsComponent],
  ['products', AdminProductsComponent],
  ['stats', AdminStatsComponent],
  ['about-items', AdminAboutComponent],
  ['about-items', AdminFeaturesComponent],
  ['channels', AdminContactComponent],
  ['members', AdminMembersComponent],
  ['meetings', AdminMeetingsComponent],
  ['bodies', AdminBodyComponent],
  ['documents', AdminDocumentsScreenComponent],
  ['licences', AdminLicencesComponent],
  ['beneficiaries', AdminBeneficiariesComponent],
  ['languages', AdminGateComponent],
  ['org-positions', AdminOrgChartComponent],
];

describe('contract manifest covers every kernel form field', () => {
  it.each(SCREENS)('%s (%o)', (collection, screen) => {
    const api = {
      list: vi.fn().mockReturnValue(of({ data: [], total: 0, page: 1, limit: 20 })),
      raw: vi.fn().mockReturnValue(of({})),
      get: vi.fn().mockReturnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AdminApiService, useValue: api },
        { provide: AdminAuthService, useValue: { isAdmin: () => true, user: () => ({ name: 'A', role: 'admin' }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({}),
            paramMap: of(convertToParamMap({})),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { data: {}, paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    TestBed.overrideComponent(screen, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(screen);
    const raw = (fixture.componentInstance as { fields: FieldDef[] | (() => FieldDef[]) }).fields;
    const fields = typeof raw === 'function' ? raw() : raw;
    const sent = fields.filter((f) => f.kind !== 'readonly').map((f) => f.name);
    expect(sent.length).toBeGreaterThan(0);
    const missing = sent.filter((name) => !KERNEL_WRITE_FIELDS[collection].includes(name));
    expect(missing, `add to KERNEL_WRITE_FIELDS['${collection}'] in scripts/contract-manifest.mjs`).toEqual([]);
  });
});

// Library redesign: the wizard sends a fixed set of keys per collection (not kernel FieldDefs).
describe('contract manifest covers the library wizard', () => {
  it.each([
    ['library', ITEM_KEYS],
    ['library-documents', DOC_KEYS],
  ] as const)('%s', (collection, keys) => {
    const missing = keys.filter((k) => !KERNEL_WRITE_FIELDS[collection].includes(k));
    expect(missing, `add to KERNEL_WRITE_FIELDS['${collection}'] in scripts/contract-manifest.mjs`).toEqual([]);
  });
});
