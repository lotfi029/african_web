/**
 * Perf pass 1.7: a short in-memory cache of rendered SSR pages.
 *
 * Every public page view used to run a full Angular render plus its API
 * calls (which leave this process, cross the public internet to the API's
 * own domain and come back). For the 60s an entry lives, a repeat view of
 * the same URL instead costs a Map lookup and a string replace.
 *
 * What is stored is the page *before* the per-request CSP nonce is
 * applied: the body still carries the build-time placeholder, and
 * server.ts stamps a fresh nonce into every response it sends, hit or miss.
 * So a cached page never repeats a nonce. Rendering depends only on the
 * URL here (no cookies or Accept-Language reach the render; the session
 * cookie is `/admin`-only and `/admin` is never cached), so a URL is a
 * complete key.
 *
 * In memory only, per process, like the API's own response cache. 60s
 * matches the API's CACHE_TTL_SECONDS and ApiService's browser memo, so an
 * admin edit shows up on the public site within the same window it already
 * did.
 */

import { SSR_DEGRADED_HEADER } from './app/core/ssr-degraded';

export interface CachedPage {
  status: number;
  statusText: string;
  headers: [string, string][];
  /** Rendered HTML, nonce placeholder still in place. */
  body: string;
}

export interface SsrCacheOptions {
  ttlMs: number;
  maxEntries: number;
  maxBytes: number;
  now?: () => number;
}

interface Entry {
  page: CachedPage;
  bytes: number;
  expiresAt: number;
}

export const SSR_CACHE_DEFAULTS: SsrCacheOptions = {
  ttlMs: 60_000,
  maxEntries: 200,
  maxBytes: 20 * 1024 * 1024,
};

/**
 * The cache key for a request, or null when the request must always be
 * rendered fresh: anything but GET, the client-rendered admin tree, and a
 * `?preview=` token (an editor's draft, unique per click).
 */
export function ssrCacheKey(req: { method: string; path: string; originalUrl: string }): string | null {
  if (req.method !== 'GET') return null;
  if (req.path === '/admin' || req.path.startsWith('/admin/')) return null;
  const query = req.originalUrl.indexOf('?');
  if (query !== -1 && new URLSearchParams(req.originalUrl.slice(query + 1)).has('preview')) return null;
  return `GET ${req.originalUrl}`;
}

/**
 * Only a plain 200 that sets no cookie, and whose render got every API
 * answer it asked for, may be shared between visitors.
 */
export function isCacheablePage(page: CachedPage): boolean {
  if (page.status !== 200) return false;
  return !page.headers.some(([name]) => {
    const lower = name.toLowerCase();
    return lower === 'set-cookie' || lower === SSR_DEGRADED_HEADER;
  });
}

export class SsrPageCache {
  private readonly entries = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<CachedPage | null>>();
  private bytes = 0;
  private readonly now: () => number;

  constructor(private readonly opts: SsrCacheOptions = SSR_CACHE_DEFAULTS) {
    this.now = opts.now ?? Date.now;
  }

  get size(): number {
    return this.entries.size;
  }

  get totalBytes(): number {
    return this.bytes;
  }

  get(key: string): CachedPage | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.delete(key);
      return undefined;
    }
    // Map keeps insertion order: re-inserting marks it most recently used.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.page;
  }

  set(key: string, page: CachedPage): void {
    // UTF-16 length * 2 is a safe upper bound on what the string holds.
    const bytes = page.body.length * 2;
    if (bytes > this.opts.maxBytes) return;
    this.delete(key);
    this.entries.set(key, { page, bytes, expiresAt: this.now() + this.opts.ttlMs });
    this.bytes += bytes;
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= this.opts.maxEntries && this.bytes <= this.opts.maxBytes) break;
      this.delete(oldest);
    }
  }

  /**
   * A cached page, or one render shared by every concurrent miss on the
   * same key (single-flight). `render` resolving null means "not a page"
   * (the Angular engine had no route); that is passed through, never
   * stored. A rejected render is not stored either, and the next request
   * tries again.
   */
  async getOrRender(key: string, render: () => Promise<CachedPage | null>): Promise<{ page: CachedPage | null; hit: boolean }> {
    const cached = this.get(key);
    if (cached) return { page: cached, hit: true };

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = render()
        .then((page) => {
          if (page && isCacheablePage(page)) this.set(key, page);
          return page;
        })
        .finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    return { page: await pending, hit: false };
  }

  clear(): void {
    this.entries.clear();
    this.bytes = 0;
  }

  private delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.bytes -= entry.bytes;
  }
}
