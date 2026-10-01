import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RedirectCommand, convertToParamMap, provideRouter, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { firstValueFrom, isObservable, type Observable } from 'rxjs';
import { canonicalMemberPath, memberProfileResolver } from './member-profile.resolver';
import type { BodyMemberDetail } from '../../core/api-types.public';

const member = (slug: 'assembly' | 'board') => ({ id: '11', governanceBody: { slug, name: '' } }) as BodyMemberDetail;
const snapshot = (sub: string, query: Record<string, string> = {}) =>
  ({ data: { memberSub: sub }, paramMap: convertToParamMap({ lang: 'en', id: '11' }), queryParamMap: convertToParamMap(query), queryParams: query }) as unknown as ActivatedRouteSnapshot;

describe('canonicalMemberPath', () => {
  it('is null when the URL matches the body', () => {
    expect(canonicalMemberPath(snapshot('board-members'), member('board'))).toBeNull();
  });
  it('points at the other body when it does not', () => {
    expect(canonicalMemberPath(snapshot('board-members'), member('assembly'))).toEqual(['/', 'en', 'governance', 'assembly-members', '11']);
  });
});

describe('memberProfileResolver', () => {
  function run(route: ActivatedRouteSnapshot) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const out = TestBed.runInInjectionContext(() => memberProfileResolver(route, {} as RouterStateSnapshot));
    return { out: out as Observable<unknown>, http: TestBed.inject(HttpTestingController) };
  }

  it('redirects a member reached under the other body, keeping the query', async () => {
    const { out, http } = run(snapshot('board-members', { preview: 'tok' }));
    expect(isObservable(out)).toBe(true);
    const done = firstValueFrom(out);
    const req = http.expectOne((r) => r.url === '/api/v1/governance/members/11');
    expect(req.request.params.get('preview')).toBe('tok');
    req.flush(member('assembly'));
    const result = await done;
    expect(result).toBeInstanceOf(RedirectCommand);
    expect((result as RedirectCommand).redirectTo.toString()).toBe('/en/governance/assembly-members/11?preview=tok');
  });

  it('maps a 404 to notFound and other failures to error', async () => {
    let { out, http } = run(snapshot('board-members'));
    let done = firstValueFrom(out);
    http.expectOne(() => true).flush({}, { status: 404, statusText: 'Not Found' });
    expect(await done).toEqual({ notFound: true });
    TestBed.resetTestingModule();
    ({ out, http } = run(snapshot('board-members')));
    done = firstValueFrom(out);
    http.expectOne(() => true).flush({}, { status: 500, statusText: 'Error' });
    expect(await done).toEqual({ error: true });
  });
});
