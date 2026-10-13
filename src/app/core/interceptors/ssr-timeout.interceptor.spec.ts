import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SSR_API_TIMEOUT_MS, ssrTimeoutInterceptor } from './ssr-timeout.interceptor';

function setup(platform: 'server' | 'browser') {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      provideHttpClient(withInterceptors([ssrTimeoutInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return { http: TestBed.inject(HttpClient), ctrl: TestBed.inject(HttpTestingController) };
}

describe('ssrTimeoutInterceptor (perf pass 1.8)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('fails a hung call on the server as a status-0 HttpErrorResponse', () => {
    const { http, ctrl } = setup('server');
    let error: unknown;
    http.get('/api/v1/home').subscribe({ error: (e) => (error = e) });
    const req = ctrl.expectOne('/api/v1/home');
    vi.advanceTimersByTime(SSR_API_TIMEOUT_MS - 1);
    expect(error).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(0);
    expect(req.cancelled).toBe(true);
  });

  it('lets a call that answers in time through on the server', () => {
    const { http, ctrl } = setup('server');
    let body: unknown;
    http.get('/api/v1/home').subscribe((b) => (body = b));
    vi.advanceTimersByTime(SSR_API_TIMEOUT_MS - 100);
    ctrl.expectOne('/api/v1/home').flush({ ok: true });
    expect(body).toEqual({ ok: true });
  });

  it('never times out in the browser', () => {
    const { http, ctrl } = setup('browser');
    let error: unknown;
    http.get('/api/v1/home').subscribe({ error: (e) => (error = e) });
    vi.advanceTimersByTime(SSR_API_TIMEOUT_MS * 10);
    expect(error).toBeUndefined();
    ctrl.expectOne('/api/v1/home').flush({});
  });
});
