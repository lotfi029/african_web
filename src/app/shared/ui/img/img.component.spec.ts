import { describe, expect, it } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ImgComponent } from './img.component';

// Doc 46 C1: a missing file renders the placeholder, never a broken image.
function render(publicId: string | null, kind?: string): ComponentFixture<ImgComponent> {
  const fixture = TestBed.createComponent(ImgComponent);
  fixture.componentRef.setInput('publicId', publicId);
  if (kind) fixture.componentRef.setInput('kind', kind);
  fixture.detectChanges();
  return fixture;
}

/** jsdom never loads images, so fake the state a real browser would report. */
function fakeState(img: HTMLImageElement, s: { currentSrc: string; complete: boolean; naturalWidth: number }): void {
  for (const [k, v] of Object.entries(s)) Object.defineProperty(img, k, { value: v, configurable: true });
}

describe('ImgComponent', () => {
  it('renders the image while the file loads', () => {
    const el: HTMLElement = render('abc').nativeElement;
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/files/abc/card');
    expect(el.querySelector('svg')).toBeNull();
  });

  it('swaps a 404 for the placeholder', () => {
    const fixture = render('abc');
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('svg.ph-art')).not.toBeNull();
  });

  it('catches an error that happened before hydration', () => {
    const fixture = render('abc');
    fakeState(fixture.nativeElement.querySelector('img'), { currentSrc: 'http://x/files/abc/card', complete: true, naturalWidth: 0 });
    fixture.componentInstance.catchEarlyFailure();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });

  it('leaves an off-screen lazy image that has not started loading alone', () => {
    const fixture = render('abc');
    fakeState(fixture.nativeElement.querySelector('img'), { currentSrc: '', complete: true, naturalWidth: 0 });
    fixture.componentInstance.catchEarlyFailure();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
  });

  it('does not flag an image that loaded', () => {
    const fixture = render('abc');
    fakeState(fixture.nativeElement.querySelector('img'), { currentSrc: 'http://x/files/abc/card', complete: true, naturalWidth: 800 });
    fixture.componentInstance.catchEarlyFailure();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
  });

  it('retries when it gets a new publicId', () => {
    const fixture = render('dead');
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    fixture.componentRef.setInput('publicId', 'alive');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('/files/alive/card');
  });

  it('draws a typed glyph for a kind, and none for generic', () => {
    expect(render(null, 'audio').nativeElement.querySelector('svg path')).not.toBeNull();
    expect(render(null).nativeElement.querySelector('svg path')).toBeNull();
  });
});
