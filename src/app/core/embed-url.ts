/**
 * The same three origins `server.ts`'s CSP `frame-src` allows (D-12) —
 * kept as a literal here rather than derived, since one is a Node-only
 * server file and the other ships in the browser bundle.
 *
 * Plan L10: both `bypassSecurityTrustResourceUrl` call sites (hero's
 * intro video, the library player) already only ever pass `embedUrl`
 * (never `sourceUrl`), and the API is documented to resolve it
 * server-side to one of these three origins — so this check is
 * belt-and-braces over the real enforcement layer, `frame-src` itself,
 * not a replacement for it. A CSP violation is blocked either way; this
 * just stops the sanitizer bypass from firing — and a malformed/foreign
 * URL from reaching an <iframe> src at all — on a value that could not
 * possibly render.
 */
const ALLOWED_EMBED_ORIGINS = new Set([
  'https://www.youtube-nocookie.com',
  'https://w.soundcloud.com',
  'https://open.spotify.com',
]);

export function safeEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return ALLOWED_EMBED_ORIGINS.has(new URL(url).origin) ? url : null;
  } catch {
    return null; // not a parseable absolute URL at all
  }
}
