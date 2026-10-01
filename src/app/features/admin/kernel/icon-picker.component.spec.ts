import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { IconPickerComponent, suggestIconFromUrl } from './icon-picker.component';
import { CHANNEL_ICON_KEYS } from '../../../shared/ui/icon/icon.data';

describe('suggestIconFromUrl (doc 50 §5.2)', () => {
  it.each([
    ['https://www.facebook.com/homeafrican', 'facebook'],
    ['https://instagram.com/x', 'instagram'],
    ['twitter.com/abc', 'x'],
    ['https://youtu.be/abc', 'youtube'],
    ['https://podcasts.apple.com/sa/podcast/1', 'apple-podcasts'],
    ['https://t.me/channel', 'telegram'],
    ['https://example.org', null],
    ['not a url at all', null],
    ['', null],
  ])('%s → %s', (url, icon) => expect(suggestIconFromUrl(url)).toBe(icon));
});

describe('IconPickerComponent', () => {
  function render(value: string | null = null) {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IconPickerComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('label', 'الأيقونة');
    const picked: (string | null)[] = [];
    fixture.componentInstance.valueChange.subscribe((v) => picked.push(v));
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, picked };
  }

  it('is a radiogroup of every icon plus "no icon", each named, the selected one checked and in the tab order', () => {
    const { el } = render('instagram');
    expect(el.querySelector('[role=radiogroup]')?.getAttribute('aria-label')).toBe('الأيقونة');
    const radios = Array.from(el.querySelectorAll('[role=radio]'));
    expect(radios.length).toBe(CHANNEL_ICON_KEYS.length + 1);
    const ig = el.querySelector('[data-key=instagram]')!;
    expect(ig.getAttribute('aria-checked')).toBe('true');
    expect(ig.getAttribute('aria-label')).toBe('إنستغرام');
    expect(radios.filter((r) => r.getAttribute('tabindex') === '0')).toEqual([ig]);
  });

  it('filters by name in either language', () => {
    const { fixture, el } = render();
    fixture.componentInstance.query.set('tele');
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('[data-key]')).map((b) => b.getAttribute('data-key'))).toEqual(['telegram']);
    fixture.componentInstance.query.set('يوتيوب');
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('[data-key]')).map((b) => b.getAttribute('data-key'))).toEqual(['youtube']);
  });

  it('emits the pick, null for "no icon"', () => {
    const { el, picked } = render();
    (el.querySelector('[data-key=youtube]') as HTMLButtonElement).click();
    (el.querySelector('.ip-none') as HTMLButtonElement).click();
    expect(picked).toEqual(['youtube', null]);
  });

  it('moves and selects with the arrow keys', () => {
    const { el, picked } = render();
    const none = el.querySelector('.ip-none') as HTMLButtonElement;
    none.focus();
    el.querySelector('[role=radiogroup]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(picked).toEqual([CHANNEL_ICON_KEYS[0]]);
  });
});
