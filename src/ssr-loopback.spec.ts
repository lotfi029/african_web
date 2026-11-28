import { describe, expect, it } from 'vitest';
import { type NodeHeaders, pinSsrRequestToLoopback } from './ssr-loopback';

describe('pinSsrRequestToLoopback (review W1)', () => {
  it('rewrites Host and drops every proxy header that can move the render URL', () => {
    const headers: NodeHeaders = {
      host: 'africa-web:4000',
      'x-forwarded-host': 'africadawah.org',
      'x-forwarded-proto': 'https',
      'x-forwarded-port': '443',
      'x-forwarded-prefix': '/x',
      forwarded: 'host=evil.example;proto=https',
      'x-forwarded-for': '203.0.113.7',
      accept: 'text/html',
    };
    pinSsrRequestToLoopback(headers, 4000);
    expect(headers).toEqual({ host: '127.0.0.1:4000', 'x-forwarded-for': '203.0.113.7', accept: 'text/html' });
  });

  it('works with no proxy headers at all', () => {
    const headers: NodeHeaders = { host: 'localhost:4000' };
    pinSsrRequestToLoopback(headers, 4100);
    expect(headers).toEqual({ host: '127.0.0.1:4100' });
  });
});
