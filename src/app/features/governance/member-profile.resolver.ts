import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { RedirectCommand, Router, type ActivatedRouteSnapshot, type ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { MEMBER_PAGE_OF } from '../../core/member';
import type { BodyMemberDetail } from '../../core/api-types.public';

export type MemberProfileResult = { member: BodyMemberDetail } | { notFound: true } | { error: true };

/**
 * Doc 50 §3.3. Same three outcomes as the news/beneficiary resolvers (a
 * real 404 for an unknown or unpublished member, a 200 error state for any
 * other failure), plus one: a member reached under the other body's URL
 * (`/board-members/:id` for a General Assembly member) is redirected to
 * its canonical path, query string kept, rather than 404'd.
 */
export function resolveMemberProfile(api: ApiService, id: string, preview: string | null): Observable<MemberProfileResult> {
  return api.get<BodyMemberDetail>(`/governance/members/${encodeURIComponent(id)}`, { preview: preview ?? undefined }).pipe(
    map((member): MemberProfileResult => ({ member })),
    catchError((err: HttpErrorResponse) => of<MemberProfileResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

/** The redirect target when the member belongs to the other body, else null. */
export function canonicalMemberPath(route: ActivatedRouteSnapshot, member: BodyMemberDetail): string[] | null {
  const want = MEMBER_PAGE_OF[member.governanceBody.slug];
  const sub = route.data['memberSub'] as string;
  if (!want || want === sub) return null;
  return ['/', route.paramMap.get('lang') ?? 'ar', 'governance', want, member.id];
}

export const memberProfileResolver: ResolveFn<MemberProfileResult | RedirectCommand> = (route) => {
  const router = inject(Router);
  return resolveMemberProfile(inject(ApiService), route.paramMap.get('id') ?? '', route.queryParamMap.get('preview')).pipe(
    map((result) => {
      if (!('member' in result)) return result;
      const target = canonicalMemberPath(route, result.member);
      return target ? new RedirectCommand(router.createUrlTree(target, { queryParams: route.queryParams }), { replaceUrl: true }) : result;
    }),
  );
};
