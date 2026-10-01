import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { describe, expect, it, beforeEach } from 'vitest';
import { SeoService, jsonLdText } from './seo.service';

describe('jsonLdText', () => {
  it('escapes < so a value cannot close the script element', () => {
    const text = jsonLdText({ headline: '</script><script>alert(1)</script>' });
    expect(text).not.toContain('<');
    expect(JSON.parse(text).headline).toBe('</script><script>alert(1)</script>');
  });
});

describe('SeoService', () => {
  let seo: SeoService;
  let doc: Document;
  const base = { title: 'T', description: 'D', path: '/news', locale: 'ar' as const };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    seo = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  const robots = () => doc.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
  const ld = () => doc.getElementById('seo-ld');

  it('sets and then clears robots, JSON-LD, prev/next and article time', () => {
    seo.set({ ...base, robots: 'noindex', ogType: 'article', publishedTime: '2026-07-02', jsonLd: { '@type': 'NewsArticle' }, prev: '/news?page=1', next: '/news?page=3' });
    expect(robots()).toBe('noindex');
    expect(ld()?.getAttribute('type')).toBe('application/ld+json');
    expect(JSON.parse(ld()!.textContent!)['@type']).toBe('NewsArticle');
    expect(doc.head.querySelector('link[rel="prev"]')?.getAttribute('href')).toMatch(/\/ar\/news\?page=1$/);
    expect(doc.head.querySelector('link[rel="next"]')?.getAttribute('href')).toMatch(/\/ar\/news\?page=3$/);
    expect(doc.head.querySelector('meta[property="article:published_time"]')?.getAttribute('content')).toBe('2026-07-02');
    expect(doc.head.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('article');

    seo.set(base);
    expect(robots()).toBeNull();
    expect(ld()).toBeNull();
    expect(doc.head.querySelector('link[rel="prev"]')).toBeNull();
    expect(doc.head.querySelector('link[rel="next"]')).toBeNull();
    expect(doc.head.querySelector('meta[property="article:published_time"]')).toBeNull();
    expect(doc.head.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
  });

  it('keeps a single JSON-LD script across calls', () => {
    seo.set({ ...base, jsonLd: { a: 1 } });
    seo.set({ ...base, jsonLd: { a: 2 } });
    expect(doc.querySelectorAll('#seo-ld').length).toBe(1);
    expect(JSON.parse(ld()!.textContent!).a).toBe(2);
  });

  it('setRobots toggles the tag on its own', () => {
    seo.set(base);
    seo.setRobots('noindex');
    expect(robots()).toBe('noindex');
    seo.setRobots(null);
    expect(robots()).toBeNull();
  });
});
