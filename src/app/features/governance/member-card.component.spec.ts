import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MemberCardComponent } from './member-card.component';
import type { BodyMember, MediaAsset } from '../../core/api-types.public';

const BASE: BodyMember = { id: '11', bodyId: '2', name: 'الدكتور عبدالرحمن العريفي', role: 'رئيس المجلس', photoAsset: null, termFromYear: null, brief: null, phone: null, email: null, hasProfile: false };

function render(member: BodyMember): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(MemberCardComponent);
  fixture.componentRef.setInput('member', member);
  fixture.componentRef.setInput('sub', 'board-members');
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('MemberCardComponent (doc 50 §3.2)', () => {
  it('shows the initial on a tinted circle without a photo', () => {
    const el = render(BASE);
    expect(el.querySelector('.mem-av.ini')?.textContent?.trim()).toBe('ع');
    expect(el.querySelector('.mem-av img')).toBeNull();
  });

  it('shows the photo when there is one', () => {
    const el = render({ ...BASE, photoAsset: { id: '7', publicId: 'p7', kind: 'image', alt: 'صورة' } as MediaAsset });
    expect(el.querySelector('.mem-av.ini')).toBeNull();
    expect(el.querySelector('.mem-av img')?.getAttribute('alt')).toBe('صورة');
  });

  it('renders name, job title, brief and ltr contact links', () => {
    const el = render({ ...BASE, brief: 'نبذة قصيرة', phone: '+966 50 123 4567', email: 'a@b.org', termFromYear: '2021' });
    expect(el.querySelector('h3')?.textContent?.trim()).toBe('الدكتور عبدالرحمن العريفي');
    expect(el.querySelector('.mem-role')?.textContent).toBe('رئيس المجلس');
    expect(el.querySelector('.mem-brief')?.textContent).toBe('نبذة قصيرة');
    expect(el.querySelector('.mem-term')?.textContent).toContain('2021');
    const [tel, mail] = Array.from(el.querySelectorAll('.mem-contact a'));
    expect(tel.getAttribute('href')).toBe('tel:+966501234567');
    expect(tel.getAttribute('dir')).toBe('ltr');
    expect(mail.getAttribute('href')).toBe('mailto:a@b.org');
  });

  // Doc 52 §2: every member has a profile page now.
  it('always links to the profile, even with no brief or body (hasProfile false or missing)', () => {
    for (const member of [BASE, { ...BASE, hasProfile: undefined }]) {
      TestBed.resetTestingModule();
      expect(render(member as BodyMember).querySelector('.mem-more')?.getAttribute('href')).toBe('/ar/governance/board-members/11');
    }
  });

  it('links the photo and the name too, but keeps one focusable link', () => {
    const el = render(BASE);
    expect(el.querySelector('.mem-av-link')?.getAttribute('href')).toBe('/ar/governance/board-members/11');
    expect(el.querySelector('h3 .mem-name-link')?.getAttribute('href')).toBe('/ar/governance/board-members/11');
    const focusable = Array.from(el.querySelectorAll('a')).filter((a) => a.getAttribute('tabindex') !== '-1');
    expect(focusable.map((a) => a.className)).toEqual(['mem-more']);
    // The heading keeps an accessible name: its link is out of the tab order, not hidden.
    expect(el.querySelector('h3 a')?.hasAttribute('aria-hidden')).toBe(false);
    expect(el.querySelector('.mem-av-link')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('links to the profile with an accessible name', () => {
    const link = render(BASE).querySelector('.mem-more');
    expect(link?.getAttribute('href')).toBe('/ar/governance/board-members/11');
    expect(link?.getAttribute('aria-label')).toBe('الملف الشخصي لـ الدكتور عبدالرحمن العريفي');
  });
});
