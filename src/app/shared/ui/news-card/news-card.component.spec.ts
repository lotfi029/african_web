import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NewsCardComponent } from './news-card.component';
import type { MediaAsset, NewsItem } from '../../../core/api-types.public';

const POST: NewsItem = { id: '1', slug: 'first-post', title: 'خبر', excerpt: 'مقتطف', body: null, publishedOn: '2026-07-02', coverAsset: null };
const COVER = { id: 'a', publicId: 'pub1', kind: 'image', alt: 'غلاف', widthPx: 1600, heightPx: 900 } as MediaAsset;

function render(item: NewsItem, preview = false): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(NewsCardComponent);
  fixture.componentRef.setInput('item', item);
  fixture.componentRef.setInput('preview', preview);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('NewsCardComponent (doc 50 §2.2)', () => {
  it('is one link to the post, with date, title and excerpt', () => {
    const el = render(POST);
    const links = el.querySelectorAll('a');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('/ar/news/first-post');
    expect(el.querySelector('h3')?.textContent).toBe('خبر');
    expect(el.querySelector('time')?.getAttribute('datetime')).toBe('2026-07-02');
    expect(el.querySelector('.ex')?.textContent).toBe('مقتطف');
  });

  it('shows the cover when there is one', () => {
    const img = render({ ...POST, coverAsset: COVER }).querySelector('.pic img');
    expect(img?.getAttribute('src')).toBe('/files/pub1/card');
    expect(img?.getAttribute('alt')).toBe('غلاف');
    expect(img?.getAttribute('loading')).toBe('lazy');
  });

  it('shows the decorative fallback tile without a cover', () => {
    const el = render(POST);
    expect(el.querySelector('.pic img')).toBeNull();
    expect(el.querySelector('.pic app-thumb-fallback svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders without a link as a preview', () => {
    const el = render(POST, true);
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('.ncard h3')?.textContent).toBe('خبر');
  });
});
