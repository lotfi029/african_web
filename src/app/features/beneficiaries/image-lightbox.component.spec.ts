import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ImageLightboxComponent, arrowStep, swipeStep } from './image-lightbox.component';
import { LocaleService } from '../../core/locale.service';
import type { BeneficiaryAttachment } from '../../core/api-types.public';

// docs/42 §5.3: arrow keys and swipes respect the reading direction — in
// Arabic (RTL) ← is next; in English (LTR) → is next.
describe('arrowStep', () => {
  it('RTL: ArrowLeft is next, ArrowRight is previous', () => {
    expect(arrowStep('ArrowLeft', 'rtl')).toBe(1);
    expect(arrowStep('ArrowRight', 'rtl')).toBe(-1);
  });
  it('LTR: ArrowRight is next, ArrowLeft is previous', () => {
    expect(arrowStep('ArrowRight', 'ltr')).toBe(1);
    expect(arrowStep('ArrowLeft', 'ltr')).toBe(-1);
  });
  it('ignores other keys', () => {
    expect(arrowStep('ArrowUp', 'rtl')).toBe(0);
    expect(arrowStep('Enter', 'ltr')).toBe(0);
  });
});

describe('swipeStep', () => {
  it('LTR: swiping left (negative dx) moves forward', () => {
    expect(swipeStep(-80, 'ltr')).toBe(1);
    expect(swipeStep(80, 'ltr')).toBe(-1);
  });
  it('RTL: swiping right moves forward', () => {
    expect(swipeStep(80, 'rtl')).toBe(1);
    expect(swipeStep(-80, 'rtl')).toBe(-1);
  });
  it('ignores a small movement (a tap)', () => {
    expect(swipeStep(12, 'rtl')).toBe(0);
  });
});

describe('ImageLightboxComponent', () => {
  function setup(locale: 'ar' | 'en') {
    const fixture = TestBed.createComponent(ImageLightboxComponent);
    TestBed.inject(LocaleService).set(locale);
    const images = [1, 2, 3].map((i) => ({ id: String(i), caption: null, asset: { publicId: 'p' + i, kind: 'image' } }) as unknown as BeneficiaryAttachment);
    fixture.componentRef.setInput('images', images);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('wraps around at both ends', () => {
    const lb = setup('ar');
    lb.step(-1);
    expect(lb.index()).toBe(2);
    lb.step(1);
    expect(lb.index()).toBe(0);
  });

  it('moves forward on ArrowLeft in Arabic', () => {
    const lb = setup('ar');
    lb.onKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(lb.index()).toBe(1);
  });

  it('shows a "2 / 3" counter', () => {
    const lb = setup('ar');
    lb.step(1);
    expect(lb.counter()).toBe('2 / 3');
  });
});
