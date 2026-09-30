import { describe, expect, it } from 'vitest';
import type { UrlSegment } from '@angular/router';
import { langSegmentMatcher } from './app.routes';

// Plan B0: the admin route sits ahead of the `langSegmentMatcher` route in
// app.routes.ts specifically because 'admin' does NOT match this matcher
// (it's 5 letters; the matcher requires exactly 2) — so there is no real
// ordering conflict between the two, but that fact is exactly the kind of
// thing a later refactor could get wrong without noticing. This spec pins
// it down.
function seg(path: string): UrlSegment {
  return { path } as UrlSegment;
}

describe('langSegmentMatcher', () => {
  it('matches a two-letter segment', () => {
    const result = langSegmentMatcher([seg('ar')]);
    expect(result).not.toBeNull();
    expect(result?.consumed).toEqual([seg('ar')]);
  });

  it('matches a wrong-but-plausible two-letter locale attempt', () => {
    expect(langSegmentMatcher([seg('fr')])).not.toBeNull();
  });

  it('does NOT match "admin" — five letters, not shaped like a locale attempt', () => {
    expect(langSegmentMatcher([seg('admin')])).toBeNull();
  });

  it('does not match an empty segment list', () => {
    expect(langSegmentMatcher([])).toBeNull();
  });
});

// Doc 46 F1: `/governance/licensing` is one segment after `governance`, so
// `governance/:sub` would capture it (and render the governance page's
// "not found") unless the licensing route comes first.
describe('licensing route order', () => {
  it('resolves /:lang/governance/licensing to the licensing page, not governance/:sub', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter, Router } = await import('@angular/router');
    const { routes } = await import('./app.routes');
    const shell = routes.find((r) => r.matcher === langSegmentMatcher)!;
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', children: shell.children! }])] });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/governance/licensing');
    let leaf = router.routerState.snapshot.root;
    while (leaf.firstChild) leaf = leaf.firstChild;
    expect(leaf.routeConfig?.path).toBe('governance/licensing');
    await router.navigateByUrl('/governance/policies');
    leaf = router.routerState.snapshot.root;
    while (leaf.firstChild) leaf = leaf.firstChild;
    expect(leaf.routeConfig?.path).toBe('governance/:sub');
  });
});
