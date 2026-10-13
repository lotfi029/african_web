import { describe, expect, it } from 'vitest';
import { PLATFORM_ID, RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ssrDegradedInterceptor } from './ssr-degraded.interceptor';
import { SSR_DEGRADED_HEADER } from '../ssr-degraded';

function run(platform: 'server' | 'browser', answer: (req: ReturnType<HttpTestingController['expectOne']>) => void): ResponseInit {
  const responseInit: ResponseInit = { status: 200 };
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: RESPONSE_INIT, useValue: responseInit },
      provideHttpClient(withInterceptors([ssrDegradedInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(HttpClient).get('/api/v1/home').subscribe({ error: () => undefined });
  answer(TestBed.inject(HttpTestingController).expectOne('/api/v1/home'));
  return responseInit;
}

const degraded = (init: ResponseInit) => new Headers(init.headers).get(SSR_DEGRADED_HEADER);

describe('ssrDegradedInterceptor (perf pass 1.7)', () => {
  it('flags the render on a network failure or timeout (status 0)', () => {
    expect(degraded(run('server', (r) => r.error(new ProgressEvent('error'))))).toBe('1');
  });

  it('flags the render on a 5xx', () => {
    expect(degraded(run('server', (r) => r.flush({}, { status: 503, statusText: 'Busy' })))).toBe('1');
  });

  it('leaves a 404 and a success alone', () => {
    expect(degraded(run('server', (r) => r.flush({}, { status: 404, statusText: 'Not Found' })))).toBeNull();
    TestBed.resetTestingModule();
    expect(degraded(run('server', (r) => r.flush({})))).toBeNull();
  });

  it('does nothing in the browser', () => {
    expect(degraded(run('browser', (r) => r.flush({}, { status: 500, statusText: 'Oops' })))).toBeNull();
  });
});
