/**
 * Perf pass 1.7: a response header the server render sets when one of its
 * API calls failed (network error, timeout or 5xx), so the page went out
 * with an empty or error state instead of its content. src/ssr-cache.ts
 * never stores a page carrying it — otherwise one API hiccup would be
 * served to every visitor of that URL for the cache's full minute — and
 * server.ts strips it before the response leaves.
 */
export const SSR_DEGRADED_HEADER = 'x-ssr-degraded';
