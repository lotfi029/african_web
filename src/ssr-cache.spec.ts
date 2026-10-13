import { describe, expect, it } from 'vitest';
import { type CachedPage, SsrPageCache, isCacheablePage, ssrCacheKey } from './ssr-cache';

const page = (body = '<html nonce="__CSP_NONCE__"></html>', extra: Partial<CachedPage> = {}): CachedPage => ({
  status: 200,
  statusText: 'OK',
  headers: [['content-type', 'text/html;charset=UTF-8']],
  body,
  ...extra,
});

function clock() {
  let t = 1_000;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('ssrCacheKey (perf pass 1.7)', () => {
  const req = (originalUrl: string, method = 'GET') => ({ method, originalUrl, path: originalUrl.split('?')[0] });

  it('keys a public GET by path and query', () => {
    expect(ssrCacheKey(req('/ar'))).toBe('GET /ar');
    expect(ssrCacheKey(req('/ar/library/audios?page=2'))).toBe('GET /ar/library/audios?page=2');
  });

  it('never caches non-GET, /admin or ?preview=', () => {
    expect(ssrCacheKey(req('/ar', 'POST'))).toBeNull();
    expect(ssrCacheKey(req('/ar', 'HEAD'))).toBeNull();
    expect(ssrCacheKey(req('/admin'))).toBeNull();
    expect(ssrCacheKey(req('/admin/news'))).toBeNull();
    expect(ssrCacheKey(req('/ar/news/x?preview=tok'))).toBeNull();
    expect(ssrCacheKey(req('/ar/news/x?a=1&preview='))).toBeNull();
  });

  it('does not mistake a public path that merely starts with "admin" for the admin tree', () => {
    expect(ssrCacheKey(req('/administration'))).toBe('GET /administration');
  });
});

describe('isCacheablePage', () => {
  it('stores only a 200 without Set-Cookie', () => {
    expect(isCacheablePage(page())).toBe(true);
    expect(isCacheablePage(page(undefined, { status: 404 }))).toBe(false);
    expect(isCacheablePage(page(undefined, { status: 301 }))).toBe(false);
    expect(isCacheablePage(page(undefined, { headers: [['Set-Cookie', 'a=b']] }))).toBe(false);
  });

  it('never stores a render whose API calls failed', () => {
    expect(isCacheablePage(page(undefined, { headers: [['x-ssr-degraded', '1']] }))).toBe(false);
  });
});

describe('SsrPageCache', () => {
  it('serves a hit until the TTL runs out', async () => {
    const c = clock();
    const cache = new SsrPageCache({ ttlMs: 60_000, maxEntries: 10, maxBytes: 1e6, now: c.now });
    let renders = 0;
    const render = async () => (renders++, page());

    expect((await cache.getOrRender('k', render)).hit).toBe(false);
    expect((await cache.getOrRender('k', render)).hit).toBe(true);
    c.advance(59_999);
    expect((await cache.getOrRender('k', render)).hit).toBe(true);
    c.advance(1);
    expect((await cache.getOrRender('k', render)).hit).toBe(false);
    expect(renders).toBe(2);
  });

  it('keeps the nonce placeholder, so every response can stamp its own nonce', async () => {
    const cache = new SsrPageCache();
    await cache.getOrRender('k', async () => page());
    const { page: hit } = await cache.getOrRender('k', async () => page('other'));
    expect(hit!.body).toContain('__CSP_NONCE__');
    const a = hit!.body.replaceAll('__CSP_NONCE__', 'n1');
    const b = hit!.body.replaceAll('__CSP_NONCE__', 'n2');
    expect(a).not.toBe(b);
  });

  it('shares one render between concurrent misses (single-flight)', async () => {
    const cache = new SsrPageCache();
    let renders = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const render = async () => {
      renders++;
      await gate;
      return page();
    };
    const all = Promise.all([cache.getOrRender('k', render), cache.getOrRender('k', render), cache.getOrRender('k', render)]);
    release();
    const results = await all;
    expect(renders).toBe(1);
    expect(results.every((r) => r.page?.status === 200 && !r.hit)).toBe(true);
  });

  it('does not store pages that are not cacheable, nor null and failed renders', async () => {
    const cache = new SsrPageCache();
    await cache.getOrRender('404', async () => page(undefined, { status: 404 }));
    await cache.getOrRender('none', async () => null);
    await expect(cache.getOrRender('boom', async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(cache.size).toBe(0);
    // A failed render is retried by the next request, not stuck in flight.
    expect((await cache.getOrRender('boom', async () => page())).page?.status).toBe(200);
  });

  it('evicts the least recently used entry past maxEntries', () => {
    const cache = new SsrPageCache({ ttlMs: 60_000, maxEntries: 2, maxBytes: 1e6 });
    cache.set('a', page());
    cache.set('b', page());
    cache.get('a'); // a is now the most recent
    cache.set('c', page());
    expect(cache.get('a')).toBeDefined();
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBeDefined();
  });

  it('keeps the total size under maxBytes', () => {
    const body = 'x'.repeat(100); // 200 bytes by the cache's estimate
    const cache = new SsrPageCache({ ttlMs: 60_000, maxEntries: 100, maxBytes: 500 });
    cache.set('a', page(body));
    cache.set('b', page(body));
    cache.set('c', page(body));
    expect(cache.totalBytes).toBeLessThanOrEqual(500);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('c')).toBeDefined();
    // A single page larger than the whole budget is simply not stored.
    cache.set('huge', page('x'.repeat(1000)));
    expect(cache.get('huge')).toBeUndefined();
  });
});
