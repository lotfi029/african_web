import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NewsComponent } from './news.component';
import type { NewsItem } from '../../../core/api-types.public';

const post = (n: number): NewsItem => ({ id: String(n), slug: `p${n}`, title: `خبر ${n}`, excerpt: null, body: null, publishedOn: '2026-07-02', coverAsset: null });

function render(news: NewsItem[]): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(NewsComponent);
  fixture.componentRef.setInput('news', news);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('home NewsComponent (doc 50 §2.3)', () => {
  // The grid reveals on scroll; report reduced motion so the reveal is skipped in jsdom.
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });

  it('shows the latest three posts as cards and an "all news" link', () => {
    const el = render([1, 2, 3, 4, 5].map(post));
    const cards = el.querySelectorAll('app-news-card a.ncard');
    expect(cards.length).toBe(3);
    expect(cards[0].getAttribute('href')).toBe('/ar/news/p1');
    // The first post is the lead story (the featured one, API 023, comes first).
    expect(el.querySelector('.hn-lead a.ncard')?.getAttribute('href')).toBe('/ar/news/p1');
    expect(el.querySelectorAll('.hn-side a.ncard').length).toBe(2);
    expect(el.querySelector('.sec-head a')?.getAttribute('href')).toBe('/ar/news');
    expect(el.querySelector('app-dialog')).toBeNull();
  });

  it('keeps the empty state, without the link', () => {
    const el = render([]);
    expect(el.querySelector('app-empty-state')).not.toBeNull();
    expect(el.querySelector('.sec-head a')).toBeNull();
  });
});
