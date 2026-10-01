import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StoreComponent } from './store.component';
import { SeoService, type SeoInput } from '../../core/seo.service';

describe('StoreComponent (doc 50 §7.3)', () => {
  it('shows the empty state and is noindex', () => {
    const calls: SeoInput[] = [];
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SeoService, useValue: { set: (i: SeoInput) => calls.push(i) } }],
    });
    const fixture = TestBed.createComponent(StoreComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toBe('المتجر');
    expect(el.querySelector('.empty b')?.textContent).toBe('المتجر قيد الإعداد');
    expect(el.querySelector('a.btn')?.getAttribute('href')).toBe('/ar');
    expect(calls[0]).toMatchObject({ path: '/store', robots: 'noindex' });
  });
});
