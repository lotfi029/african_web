/** Shape of Node's `IncomingHttpHeaders` (kept local: the spec build has no Node types). */
export type NodeHeaders = Record<string, string | string[] | undefined>;

/**
 * Review W1: point the SSR render's own request URL at this process's
 * loopback address, whatever the reverse proxy in front says.
 *
 * @angular/ssr builds the render URL (and so the origin every relative
 * `/api/v1/...` HttpClient call resolves against) from `Forwarded` /
 * `X-Forwarded-Host` / `-Port` / `-Proto` first, and only then from the
 * Host header (createRequestUrl, in @angular/ssr/node). Caddy sends
 * X-Forwarded-Host and X-Forwarded-Proto on every request, so rewriting
 * Host alone left the render on https://africadawah.org: every SSR API call
 * left the container, went through the public edge and came back in. The
 * proxy headers are dropped here so Host is all that is left.
 *
 * `X-Forwarded-For` stays: it never reaches the URL, and Express has
 * already used it for `req.ip` (`trust proxy`) by the time this runs.
 * Nothing in the rendered app reads the request origin — canonicals,
 * hreflang and JSON-LD all come from `environment.siteOrigin`.
 *
 * Mutates `headers` in place (it is `req.headers`).
 */
export function pinSsrRequestToLoopback(headers: NodeHeaders, port: number): void {
  headers['host'] = `127.0.0.1:${port}`;
  for (const name of Object.keys(headers)) {
    const lower = name.toLowerCase();
    if (lower === 'forwarded' || (lower.startsWith('x-forwarded-') && lower !== 'x-forwarded-for')) delete headers[name];
  }
}
