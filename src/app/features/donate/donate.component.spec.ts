import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { DonateComponent } from './donate.component';
import { SeoService } from '../../core/seo.service';
import type { HomePayload, Product } from '../../core/api-types.public';

// Doc 46 F5: the donate page.
const PRODUCT: Product = { id: '1', slug: 'p', title: 'كفالة طالب', summary: null, priceSar: '100.00', imageAsset: null, sortOrder: 1 } as Product;

function render(products: Product[], donations: boolean, donateNote: string | null): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      { provide: SeoService, useValue: { set: () => {} } },
      { provide: ActivatedRoute, useValue: { data: of({ home: { products, features: { donations }, settings: { donateNote } } as unknown as HomePayload }) } },
    ],
  });
  const fixture = TestBed.createComponent(DonateComponent);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('DonateComponent', () => {
  // The product grid reveals on scroll; jsdom has neither matchMedia nor
  // IntersectionObserver, so report reduced motion and the reveal is skipped.
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });

  it('shows the products without a donate button while donations are off', () => {
    const el = render([PRODUCT], false, null);
    expect(el.querySelectorAll('.prod').length).toBe(1);
    expect(el.querySelector('.prod .price')?.textContent).toContain('100.00');
    expect(el.querySelector('.prod button')).toBeNull();
  });

  it('shows the donate button once donations are on', () => {
    expect(render([PRODUCT], true, null).querySelector('.prod button')).not.toBeNull();
  });

  it('renders the note as HTML, and hides it when empty', () => {
    expect(render([], false, '<p>حوّل إلى الحساب</p>').querySelector('.donate-how .prose p')?.textContent).toBe('حوّل إلى الحساب');
    TestBed.resetTestingModule();
    expect(render([PRODUCT], false, '  ').querySelector('.donate-how')).toBeNull();
  });

  it('is the page head only with nothing to show', () => {
    const el = render([], false, null);
    expect(el.querySelector('.ph h1')?.textContent).toContain('تبرع الآن');
    expect(el.querySelector('.donate-body')).toBeNull();
  });
});
