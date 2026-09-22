import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { HTTP_TRANSFER_CACHE_ORIGIN_MAP } from '@angular/common/http';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { environment } from '../environments/environment';

// Must match server.ts's PORT exactly — server.ts overrides the SSR
// request's Host header to this same loopback origin (plan B4) so its own
// HttpClient calls skip a round trip out to the public domain and back.
//
// Verified this mapping is not actually load-bearing for this app today:
// Angular's HTTP transfer-cache computes its key from the *relative* URL
// as given to HttpClient.get() (e.g. '/api/v1/home'), before
// platform-server's own interceptor absolutizes it against
// PlatformLocation for the real fetch — so the cache interceptor never
// sees the loopback origin server.ts's override introduces, and
// read_network_requests after hydration confirms zero /api/v1/* calls
// either way. HTTP_TRANSFER_CACHE_ORIGIN_MAP (server-only — throws if it
// reaches the client bundle) is kept anyway as a defensive no-op: if a
// future Angular version ever moves the cache interceptor to run after
// URL absolutization, this is what keeps the server- and client-resolved
// cache keys matching instead of silently starting to double-fetch.
const SSR_PORT = Number(process.env['PORT']) || 4000;

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: HTTP_TRANSFER_CACHE_ORIGIN_MAP, useValue: { [`http://127.0.0.1:${SSR_PORT}`]: environment.siteOrigin } },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
