import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RESPONSE_INIT } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { type Observable, of, throwError } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { GovernanceComponent } from './governance.component';
import { ApiService } from '../../core/api.service';
import { SeoService, type SeoInput } from '../../core/seo.service';

// Review W3: unknown /governance/:sub and a missing meeting are real 404s.
function render(params: Record<string, string>, query: Record<string, string>, get: (path: string, q?: Record<string, unknown>) => Observable<unknown>) {
  const calls: [string, Record<string, unknown> | undefined][] = [];
  const seoCalls: SeoInput[] = [];
  const responseInit: { status?: number } = {};
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeoService, useValue: { set: (i: SeoInput) => seoCalls.push(i) } },
      { provide: RESPONSE_INIT, useValue: responseInit },
      {
        provide: ApiService,
        useValue: {
          get: (path: string, q?: Record<string, unknown>) => {
            calls.push([path, q]);
            return get(path, q);
          },
        },
      },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap(params)), queryParamMap: of(convertToParamMap(query)), data: of({ home: null }) } },
    ],
  });
  const fixture = TestBed.createComponent(GovernanceComponent);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, calls, seoCalls, responseInit };
}

const MEETING = {
  meeting: { id: '5', title: 'الاجتماع', summary: null, attendeesCount: 3, totalMembers: 5, resolutions: null, minutesAsset: null },
  attachments: [],
};

describe('GovernanceComponent not-found (review W3)', () => {
  it('an unknown sub-page renders the not-found page with a 404, and asks the API nothing', () => {
    const { el, calls, responseInit } = render({ sub: 'xyz' }, {}, () => of({}));
    expect(el.querySelector('app-not-found')).not.toBeNull();
    expect(el.querySelector('.gov-main')).toBeNull();
    expect(responseInit.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it('a meeting the API 404s renders the not-found page with a 404', () => {
    const { el, responseInit } = render({ sub: 'board-meetings', id: '999' }, {}, () => throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(el.querySelector('app-not-found')).not.toBeNull();
    expect(responseInit.status).toBe(404);
  });

  it('any other meeting failure keeps the page and its error state', () => {
    const err = Object.assign(new HttpErrorResponse({ status: 503 }), { uiMessage: 'تعذر' });
    const { el, responseInit } = render({ sub: 'board-meetings', id: '5' }, {}, () => throwError(() => err));
    expect(el.querySelector('app-not-found')).toBeNull();
    expect(el.querySelector('.gov-main app-empty-state')).not.toBeNull();
    expect(responseInit.status).toBeUndefined();
  });

  it('encodes the meeting id and forwards ?preview=, which makes the page noindex', () => {
    const { calls, seoCalls } = render({ sub: 'board-meetings', id: '5/../x' }, { preview: 'tok' }, () => of(MEETING));
    expect(calls).toEqual([['/governance/meetings/5%2F..%2Fx', { preview: 'tok' }]]);
    expect(seoCalls.at(-1)).toMatchObject({ robots: 'noindex' });
  });

  it('without ?preview= sends no preview and stays indexable', () => {
    const { calls, seoCalls } = render({ sub: 'board-meetings', id: '5' }, {}, () => of(MEETING));
    expect(calls).toEqual([['/governance/meetings/5', { preview: undefined }]]);
    expect(seoCalls.at(-1)?.robots).toBeUndefined();
  });
});
