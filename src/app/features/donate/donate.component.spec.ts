import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { DonateComponent } from './donate.component';
import { SeoService } from '../../core/seo.service';
import type { HomePayload } from '../../core/api-types.public';

// Doc 46 F5: the donate page. The products grid left with «مجالات عملنا»:
// the page is the head, the admin's note and a contact line.
function render(donateNote: string | null): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      { provide: SeoService, useValue: { set: () => {} } },
      { provide: ActivatedRoute, useValue: { data: of({ home: { products: [], features: { donations: true }, settings: { donateNote } } as unknown as HomePayload }) } },
    ],
  });
  const fixture = TestBed.createComponent(DonateComponent);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('DonateComponent', () => {
  it('renders the note as HTML, and hides it when empty', () => {
    expect(render('<p>حوّل إلى الحساب</p>').querySelector('.donate-how .prose p')?.textContent).toBe('حوّل إلى الحساب');
    TestBed.resetTestingModule();
    expect(render('  ').querySelector('.donate-how')).toBeNull();
  });

  it('never shows products, prices or an amount button', () => {
    const el = render('<p>x</p>');
    expect(el.querySelector('.prod, .price, app-work-field-grid')).toBeNull();
  });

  it('is the page head and the store button only with no note', () => {
    const el = render(null);
    expect(el.querySelector('.ph h1')?.textContent).toContain('تبرع الآن');
    expect(el.querySelector('.donate-body')).toBeNull();
  });

  it('sends the donor to the donation store in the page locale', () => {
    const cta = render(null).querySelector('.ph a.donate-store');
    expect(cta?.getAttribute('href')).toBe('https://store.africadawah.org/ar/');
    expect(cta?.textContent?.trim()).toBe('تبرع عبر متجر التبرعات');
  });
});
