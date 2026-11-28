/**
 * The backend is trusted, but a redirect target sourced from a database
 * row — rather than redirect-map.ts's own hardcoded LEGACY_REDIRECTS
 * literal — is one bad insert away from being an open redirect. server.ts
 * applies this to the API-resolved layers only.
 *
 * Same-origin paths only: a leading `/`, and the second character neither
 * `/` nor a backslash — browsers treat `/\evil.com` exactly like
 * `//evil.com`, a protocol-relative URL (review W4). Control characters
 * are rejected anywhere: the URL parser strips tab/CR/LF, so a tab between
 * the slashes would collapse to `//evil.com` too, and none belongs in a
 * real path.
 */
const BACKSLASH = String.fromCharCode(92);
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;

export function isSafeRedirectTarget(toPath: string): boolean {
  return toPath.startsWith('/') && toPath[1] !== '/' && toPath[1] !== BACKSLASH && !CONTROL_CHAR.test(toPath);
}
