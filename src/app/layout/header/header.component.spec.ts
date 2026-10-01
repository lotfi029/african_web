import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeaderComponent, sectionOf } from './header.component';

function render(): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(HeaderComponent);
  fixture.detectChanges();
  return fixture.nativeElement;
}

// The top-level labels of a nav, dropdown triggers included, in DOM order.
function topLevel(nav: Element): string[] {
  return Array.from(nav.children).map((c) => (c.matches('.dd') ? c.querySelector('button') : c.matches('details') ? c.querySelector('summary') : c)!.textContent!.trim());
}

describe('HeaderComponent (doc 50 §7)', () => {
  it('renders the desktop nav and the phone panel in the same order', () => {
    const el = render();
    const desktop = topLevel(el.querySelector('nav.nav')!);
    const phone = topLevel(el.querySelector('.mnav nav')!).slice(0, desktop.length);
    expect(desktop).toEqual(['الرئيسية', 'من نحن', 'المكتبة', 'الحوكمة', 'المستفيدون', 'تواصل معنا']);
    expect(phone).toEqual(desktop);
  });

  it('puts the store button between the language button and the burger', () => {
    const acts = Array.from(render().querySelector('.acts')!.children);
    const store = acts.findIndex((c) => c.classList.contains('store-btn'));
    expect(acts[store - 1].classList.contains('lang')).toBe(true);
    expect(acts[store + 1].classList.contains('burger')).toBe(true);
    expect(acts[store].getAttribute('href')).toBe('/ar/store');
    expect(acts[store].getAttribute('aria-label')).toBe('المتجر');
  });

  it('lists the store in the phone panel too, and keeps the gate CTA', () => {
    const el = render();
    expect(el.querySelector('.mnav .mnav-store')?.getAttribute('href')).toBe('/ar/store');
    expect(el.querySelector('.mnav .mnav-cta')?.getAttribute('href')).toBe('/ar/gate');
  });
});

describe('sectionOf', () => {
  it.each([
    ['/ar/library/audios?lang=ha', 'library'],
    ['/en/governance/board-members#x', 'governance'],
    ['/ar/beneficiaries', null],
    ['/ar', null],
  ])('%s → %s', (url, expected) => {
    expect(sectionOf(url)).toBe(expected);
  });
});
