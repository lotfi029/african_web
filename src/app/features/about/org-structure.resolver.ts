import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { OrgNode } from '../../core/api-types.public';

export type OrgStructureResult = { nodes: OrgNode[] } | { error: true };

/** 018: `GET /org-chart` — the published positions as a forest. A failure is a 200 error state on the page. */
export const orgStructureResolver: ResolveFn<OrgStructureResult> = () =>
  inject(ApiService)
    .get<{ data: OrgNode[] }>('/org-chart')
    .pipe(
      map((res): OrgStructureResult => ({ nodes: res.data ?? [] })),
      catchError(() => of<OrgStructureResult>({ error: true })),
    );
