import { describe, expect, it, vi } from 'vitest';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeaderComponent, sectionOf } from './header.component';
import { governanceItems } from '../../core/nav-data';

// The document listeners attach in a microtask after the effect that
// notices a menu opened (perf pass 1.5): run change detection, then let
// that microtask go.
async function settle(fixture: ComponentFixture<HeaderComponent>): Promise<void> {
  fixture.detectChanges();
  await Promise.resolve();
}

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
    expect(desktop).toEqual(['الرئيسية', 'من نحن', 'المكتبة', 'الحوكمة', 'المستفيدون', 'الشركاء', 'تواصل معنا']);
    expect(phone).toEqual(desktop);
  });

  it('puts the donate button between the language button and the burger, leading to the donation store', () => {
    const acts = Array.from(render().querySelector('.acts')!.children);
    const donate = acts.findIndex((c) => c.classList.contains('donate-btn'));
    expect(acts[donate - 1].classList.contains('lang')).toBe(true);
    expect(acts[donate + 1].classList.contains('burger')).toBe(true);
    expect(acts[donate].getAttribute('href')).toBe('https://store.africadawah.org/ar/');
    expect(acts[donate].getAttribute('target')).toBeNull();
    expect(acts[donate].getAttribute('aria-label')).toBe('تبرع');
  });

  it('lists donate once in the phone panel, leading to the donation store, and keeps the gate CTA', () => {
    const el = render();
    expect(el.querySelector('.mnav .mnav-donate')?.getAttribute('href')).toBe('https://store.africadawah.org/ar/');
    expect(el.querySelectorAll('.mnav a[href^="https://store.africadawah.org"]')).toHaveLength(1);
    expect(el.querySelector('.mnav a[href="/ar/donate"]')).toBeNull();
    expect(el.querySelector('.mnav a[href="/ar/store"]')).toBeNull();
    expect(el.querySelector('.mnav .mnav-cta')?.getAttribute('href')).toBe('/ar/gate');
  });
});

// Doc 52 §1.2: the governance menu is rendered from GOVERNANCE_NAV.
describe('HeaderComponent governance menu (doc 52 §1.2)', () => {
  const hrefs = (root: Element) => Array.from(root.querySelectorAll('a')).map((a) => a.getAttribute('href'));
  const expected = governanceItems().map((i) => `/ar/governance/${i.slug}`);

  it('lists every governance page once on desktop and once in the phone panel, in menu order', () => {
    const el = render();
    expect(hrefs(el.querySelector('#dd-governance-menu')!)).toEqual(expected);
    const panel = Array.from(el.querySelectorAll('.mnav details')).find((d) => d.querySelector('summary')!.textContent!.includes('الحوكمة'))!;
    expect(hrefs(panel)).toEqual(expected);
  });

  it('shows the assembly hub as a parent row with its members and meetings indented under it', () => {
    const menu = render().querySelector('#dd-governance-menu')!;
    const hub = menu.querySelector('a.hub')!;
    expect(hub.getAttribute('href')).toBe('/ar/governance/general-assembly');
    expect(hub.textContent!.trim()).toBe('الجمعية العمومية');
    expect(Array.from(menu.querySelectorAll('a.child')).map((a) => a.getAttribute('href'))).toEqual(['/ar/governance/assembly-members', '/ar/governance/assembly-meetings']);
    expect(menu.querySelectorAll('.col')).toHaveLength(2);
  });

  it('walks from the last bodies link into the first documents link with ArrowDown', () => {
    const el = render();
    document.body.appendChild(el);
    const menu = el.querySelector<HTMLElement>('#dd-governance-menu')!;
    const [bodies, docs] = Array.from(menu.querySelectorAll('.col'));
    const lastBody = Array.from(bodies.querySelectorAll('a')).at(-1)!;
    lastBody.focus();
    lastBody.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(docs.querySelector('a'));
    el.remove();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    document.body.appendChild(el);
    const trigger = el.querySelector<HTMLButtonElement>('button[aria-controls="dd-governance-menu"]')!;
    trigger.click();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    el.querySelector<HTMLElement>('#dd-governance-menu a')!.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    el.remove();
  });
});

// Perf pass 1.5: document-wide listeners only while something is open.
describe('HeaderComponent document listeners', () => {
  function mount() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    document.body.appendChild(el);
    const trigger = el.querySelector<HTMLButtonElement>('button[aria-controls="dd-library-menu"]')!;
    return { fixture, el, trigger };
  }

  it('binds no document listener while everything is closed', async () => {
    const spy = vi.spyOn(document, 'addEventListener');
    const { fixture, el } = mount();
    await settle(fixture);
    expect(spy.mock.calls.filter(([type]) => type === 'click' || type === 'keydown')).toHaveLength(0);
    spy.mockRestore();
    el.remove();
  });

  it('closes on an outside click, and unbinds once closed', async () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { fixture, el, trigger } = mount();
    trigger.click();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    document.body.click();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(remove.mock.calls.some(([type]) => type === 'click')).toBe(true);
    remove.mockRestore();
    el.remove();
  });

  it('stays open on a click inside the menu that is not a link', async () => {
    const { fixture, el, trigger } = mount();
    trigger.click();
    await settle(fixture);
    el.querySelector<HTMLElement>('#dd-library-menu')!.click();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    el.remove();
  });

  it('is not closed by the very click that opened it', async () => {
    const { fixture, el, trigger } = mount();
    // Even if that click reached the document, the listener is not bound yet.
    trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    el.remove();
  });

  it('closes the phone menu on Escape and returns focus to the burger', async () => {
    const { fixture, el } = mount();
    const burger = el.querySelector<HTMLButtonElement>('.burger')!;
    burger.click();
    await settle(fixture);
    expect(el.querySelector('.mnav')!.classList.contains('open')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle(fixture);
    expect(el.querySelector('.mnav')!.classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(burger);
    el.remove();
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
