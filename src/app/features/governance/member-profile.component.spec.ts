import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RESPONSE_INIT } from '@angular/core';
import { of } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MemberProfileComponent } from './member-profile.component';
import { SeoService, type SeoInput } from '../../core/seo.service';
import type { BodyMemberDetail } from '../../core/api-types.public';
import type { MemberProfileResult } from './member-profile.resolver';

const MEMBER: BodyMemberDetail = {
  id: '11', bodyId: '2', name: 'عبدالرحمن العريفي', role: 'رئيس المجلس', photoAsset: null, termFromYear: '2021',
  brief: 'نبذة', phone: null, email: 'a@b.org', hasProfile: true, body: '<p>سيرة</p>', governanceBody: { slug: 'board', name: 'مجلس الإدارة' },
};

function render(result: MemberProfileResult, query: Record<string, string> = {}) {
  const seoCalls: SeoInput[] = [];
  const responseInit: { status?: number } = {};
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeoService, useValue: { set: (i: SeoInput) => seoCalls.push(i) } },
      { provide: RESPONSE_INIT, useValue: responseInit },
      { provide: ActivatedRoute, useValue: { data: of({ result }), queryParamMap: of(convertToParamMap(query)) } },
    ],
  });
  const fixture = TestBed.createComponent(MemberProfileComponent);
  fixture.detectChanges();
  TestBed.tick();
  return { el: fixture.nativeElement as HTMLElement, seoCalls, responseInit };
}

describe('MemberProfileComponent (doc 50 §3.3)', () => {
  it('renders the body, with the aside first in the DOM (portrait first on phones)', () => {
    const { el } = render({ member: MEMBER });
    expect(el.querySelector('h1')?.textContent).toBe('عبدالرحمن العريفي');
    const profile = el.querySelector('.mem-profile')!;
    expect(profile.children[0].classList.contains('mem-aside')).toBe(true);
    expect(el.querySelector('.mem-main .prose p')?.textContent).toBe('سيرة');
    expect(el.querySelector('.mem-aside dd a')?.getAttribute('href')).toBe('/ar/governance/board-members');
    expect(el.querySelector('.mem-aside .mem-contact a')?.getAttribute('dir')).toBe('ltr');
  });

  it('falls back to the brief, then to the empty state', () => {
    expect(render({ member: { ...MEMBER, body: null } }).el.querySelector('.mem-lead')?.textContent).toBe('نبذة');
    TestBed.resetTestingModule();
    // Doc 52 §2: a member with no bio still gets the page, with one neutral line.
    const bare = render({ member: { ...MEMBER, body: null, brief: null } }).el;
    expect(bare.querySelector('.mem-main .mem-nobio')?.textContent).toBe('لم تُضف نبذة بعد.');
    expect(bare.querySelector('.mem-main app-empty-state')).toBeNull();
    expect(bare.querySelector('h1')?.textContent).toBe('عبدالرحمن العريفي');
    expect(bare.querySelector('.mem-aside .mem-contact a[href^="mailto:"]')).not.toBeNull();
  });

  it('sets SEO with Person JSON-LD; noindex in preview', () => {
    const { seoCalls } = render({ member: MEMBER }, { preview: 't' });
    const seo = seoCalls.at(-1)!;
    expect(seo.title).toBe('عبدالرحمن العريفي — رئيس المجلس');
    expect(seo.description).toBe('نبذة');
    expect(seo.path).toBe('/governance/board-members/11');
    expect(seo.robots).toBe('noindex');
    expect(seo.jsonLd).toMatchObject({ '@type': 'Person', name: 'عبدالرحمن العريفي', jobTitle: 'رئيس المجلس', worksFor: { '@type': 'Organization' } });
  });

  it('an unknown member is a real 404', () => {
    const { el, responseInit } = render({ notFound: true });
    expect(el.querySelector('app-not-found')).not.toBeNull();
    expect(responseInit.status).toBe(404);
  });
});
