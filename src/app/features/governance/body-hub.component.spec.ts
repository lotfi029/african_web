import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RESPONSE_INIT } from '@angular/core';
import { of } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BodyHubComponent } from './body-hub.component';
import { SeoService, type SeoInput } from '../../core/seo.service';
import type { BodyHubResponse, BodyMember, MeetingListItem } from '../../core/api-types.public';
import type { BodyHubResult } from './body-hub.resolver';

const member = (id: string): BodyMember => ({
  id, bodyId: '1', name: `عضو ${id}`, role: 'عضو', photoAsset: null, termFromYear: null, brief: null, phone: null, email: null, hasProfile: true,
});
const meeting = (id: string, heldOn: string): MeetingListItem =>
  ({ id, bodyId: '1', meetingNo: Number(id), title: `اجتماع ${id}`, heldOn, venue: null, summary: null, hasMinutes: false }) as unknown as MeetingListItem;

const HUB: BodyHubResponse = {
  body: { id: '1', slug: 'assembly', name: 'الجمعية العمومية', description: 'وصف', intro: '<p>مقدمة</p>', coverAsset: null },
  counts: { members: 12, meetings: 4 },
  members: [member('1'), member('2')],
  meetings: [meeting('3', '2025-01-10'), meeting('2', '2024-01-10')],
};

function render(result: BodyHubResult) {
  const seoCalls: SeoInput[] = [];
  const responseInit: { status?: number } = {};
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeoService, useValue: { set: (i: SeoInput) => seoCalls.push(i) } },
      { provide: RESPONSE_INIT, useValue: responseInit },
      { provide: ActivatedRoute, useValue: { data: of({ result, bodySlug: 'assembly', sub: 'general-assembly', home: null }), queryParamMap: of(convertToParamMap({})) } },
    ],
  });
  const fixture = TestBed.createComponent(BodyHubComponent);
  fixture.detectChanges();
  TestBed.tick();
  return { el: fixture.nativeElement as HTMLElement, seoCalls, responseInit };
}

describe('BodyHubComponent (doc 52 §1.4)', () => {
  it('renders the body, two cards with counts, the intro, the members strip and the latest meetings', () => {
    const { el, seoCalls } = render({ hub: HUB });
    expect(el.querySelector('h1')?.textContent).toBe('الجمعية العمومية');
    const cards = Array.from(el.querySelectorAll('.hub-card'));
    expect(cards.map((c) => c.getAttribute('href'))).toEqual(['/ar/governance/assembly-members', '/ar/governance/assembly-meetings']);
    expect(cards.map((c) => c.querySelector('.n')!.textContent!.trim())).toEqual(['12', '4']);
    expect(el.querySelector('.hub-intro p')?.textContent).toBe('مقدمة');
    expect(el.querySelectorAll('app-member-card')).toHaveLength(2);
    expect(el.querySelectorAll('app-meeting-row a.meet')).toHaveLength(2);
    expect(el.querySelector('app-meeting-row a.meet')?.getAttribute('href')).toBe('/ar/governance/assembly-meetings/3');
    expect(seoCalls.at(-1)).toMatchObject({ title: 'الجمعية العمومية — الدعوة والتعليم باللغات الأفريقية', path: '/governance/general-assembly' });
  });

  it('with no members and no meetings keeps both cards ("قريباً") and hides both strips', () => {
    const { el } = render({ hub: { ...HUB, counts: { members: 0, meetings: 0 }, members: [], meetings: [], body: { ...HUB.body, intro: null } } });
    const cards = Array.from(el.querySelectorAll('.hub-card'));
    expect(cards).toHaveLength(2);
    expect(cards.map((c) => c.querySelector('.n')!.textContent!.trim())).toEqual(['قريباً', 'قريباً']);
    expect(el.querySelector('.hub-sec')).toBeNull();
    expect(el.querySelector('.hub-intro')).toBeNull();
  });

  it('an unknown or unpublished body is a real 404', () => {
    const { el, responseInit } = render({ notFound: true });
    expect(el.querySelector('app-not-found')).not.toBeNull();
    expect(responseInit.status).toBe(404);
  });

  it('any other failure keeps a 200 and shows an error state', () => {
    const { el, responseInit } = render({ error: true });
    expect(el.querySelector('app-empty-state')).not.toBeNull();
    expect(responseInit.status).toBe(200);
  });
});
