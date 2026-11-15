import { beforeEach, describe, expect, it } from 'vitest';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { WorkFieldGridComponent } from './work-field-grid.component';
import type { Product } from '../../../core/api-types.public';

const base: Product = { id: '1', slug: 'a', title: 'التعليم', summary: 'تعليم بلغات أفريقية', priceSar: '100.00', linkUrl: null, imageAsset: null, sortOrder: 1 };

@Component({
  imports: [WorkFieldGridComponent],
  template: `<app-work-field-grid [products]="products()" />`,
})
class HostComponent {
  readonly products = signal<Product[]>([]);
}

function render(products: Product[]): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.products.set(products);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('WorkFieldGridComponent', () => {
  // The grid reveals on scroll; jsdom has neither matchMedia nor IntersectionObserver.
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });

  it('never shows a price or a donate button', () => {
    const el = render([base]);
    expect(el.textContent).not.toContain('100.00');
    expect(el.querySelector('button')).toBeNull();
  });

  it('renders a card without a link as a plain card', () => {
    const el = render([base]);
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('.wf-card h3')?.textContent).toBe('التعليم');
  });

  it('links a site path in the current locale, in the same tab', () => {
    const a = render([{ ...base, linkUrl: '/library/books' }]).querySelector('a.wf-card') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('/ar/library/books');
    expect(a.getAttribute('target')).toBeNull();
  });

  it('opens an external URL in a new tab', () => {
    const a = render([{ ...base, linkUrl: 'https://example.org' }]).querySelector('a.wf-card') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://example.org');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener');
  });
});
