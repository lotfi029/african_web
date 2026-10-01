import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RESPONSE_INIT } from '@angular/core';
import { of } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NewsDetailComponent, newsArticleLd } from './news-detail.component';
import { SeoService, type SeoInput } from '../../core/seo.service';
import type { MediaAsset, NewsDetail } from '../../core/api-types.public';
import type { NewsPostResult } from './news-post.resolver';

const POST: NewsDetail = {
  id: '3',
  slug: 'library-launched',
  title: 'إطلاق المكتبة',
  excerpt: 'مواد دعوية',
  body: '<p>نص</p>',
  publishedOn: '2026-07-02',
  coverAsset: { id: '31', publicId: 'pub31', kind: 'image', alt: 'غلاف' } as MediaAsset,
  prev: { slug: 'older', title: 'أقدم' },
  next: null,
};

function render(result: NewsPostResult, query: Record<string, string> = {}) {
  const seoCalls: SeoInput[] = [];
  const responseInit: { status?: number } = {};
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeoService, useValue: { set: (i: SeoInput) => seoCalls.push(i) } },
      { provide: RESPONSE_INIT, useValue: responseInit },
      { provide: ActivatedRoute, useValue: { data: of({ result }), queryParamMap: of(convertToParamMap(query)) } },
    ],
  });
  const fixture = TestBed.createComponent(NewsDetailComponent);
  fixture.detectChanges();
  TestBed.tick();
  return { el: fixture.nativeElement as HTMLElement, seoCalls, responseInit };
}

describe('NewsDetailComponent (doc 50 §2.5)', () => {
  it('renders the post and sets article SEO with NewsArticle JSON-LD', () => {
    const { el, seoCalls } = render({ post: POST });
    expect(el.querySelector('h1')?.textContent).toBe('إطلاق المكتبة');
    expect(el.querySelector('.lead')?.textContent).toBe('مواد دعوية');
    expect(el.querySelector('.prose p')?.textContent).toBe('نص');
    const cover = el.querySelector('.cover img');
    expect(cover?.getAttribute('loading')).toBe('eager');
    expect(cover?.getAttribute('fetchpriority')).toBe('high');
    expect(el.querySelector('.bn-nav-prev')?.getAttribute('href')).toBe('/ar/news/older');
    expect(el.querySelector('.bn-nav-next')).toBeNull();

    const seo = seoCalls.at(-1)!;
    expect(seo.title).toContain('إطلاق المكتبة');
    expect(seo.path).toBe('/news/library-launched');
    expect(seo.ogType).toBe('article');
    expect(seo.publishedTime).toBe('2026-07-02');
    expect(seo.image).toMatch(/\/files\/pub31\/full$/);
    expect(seo.robots).toBeUndefined();
    expect(seo.jsonLd).toMatchObject({ '@type': 'NewsArticle', headline: 'إطلاق المكتبة', datePublished: '2026-07-02' });
  });

  it('is noindex in preview', () => {
    const { el, seoCalls } = render({ post: POST }, { preview: 'tok' });
    expect(seoCalls.at(-1)!.robots).toBe('noindex');
    expect(el.querySelector('.preview-note')).not.toBeNull();
  });

  it('an unknown slug renders the not-found page with a 404 status', () => {
    const { el, responseInit, seoCalls } = render({ notFound: true });
    expect(el.querySelector('app-not-found')).not.toBeNull();
    expect(responseInit.status).toBe(404);
    expect(seoCalls.length).toBe(0);
  });

  it('any other failure keeps a 200 with an error message', () => {
    const { el, responseInit } = render({ error: true });
    expect(el.querySelector('app-empty-state')).not.toBeNull();
    expect(responseInit.status).toBe(200);
  });
});

describe('newsArticleLd', () => {
  it('omits image and description when absent', () => {
    const ld = newsArticleLd({ ...POST, excerpt: null }, 'https://x/ar/news/a', undefined, 'Site', 'ar');
    expect(ld['image']).toBeUndefined();
    expect(ld['description']).toBeUndefined();
    expect(ld['publisher']).toEqual({ '@type': 'Organization', name: 'Site' });
  });
});
