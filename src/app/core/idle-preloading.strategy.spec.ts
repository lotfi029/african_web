import { describe, expect, it } from 'vitest';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { IdlePreloadingStrategy, connectionAllowsPreload } from './idle-preloading.strategy';
import { routes } from '../app.routes';

describe('connectionAllowsPreload (perf pass 1.4)', () => {
  it('allows an unknown or fast connection', () => {
    expect(connectionAllowsPreload(undefined)).toBe(true);
    expect(connectionAllowsPreload({ effectiveType: '4g' })).toBe(true);
    expect(connectionAllowsPreload({ effectiveType: '3g' })).toBe(true);
  });

  it('skips Save-Data and 2G-class links', () => {
    expect(connectionAllowsPreload({ saveData: true, effectiveType: '4g' })).toBe(false);
    expect(connectionAllowsPreload({ effectiveType: '2g' })).toBe(false);
    expect(connectionAllowsPreload({ effectiveType: 'slow-2g' })).toBe(false);
  });
});

describe('IdlePreloadingStrategy', () => {
  function strategy(platform: 'browser' | 'server') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(IdlePreloadingStrategy);
  }

  it('loads a marked route once idle', async () => {
    let loaded = false;
    await firstValueFrom(strategy('browser').preload({ path: 'x', data: { preload: true } }, () => ((loaded = true), of('chunk'))));
    expect(loaded).toBe(true);
  });

  it('never loads an unmarked route, or anything on the server', async () => {
    let loaded = false;
    const load = () => ((loaded = true), of('chunk'));
    await firstValueFrom(strategy('browser').preload({ path: 'x' }, load));
    TestBed.resetTestingModule();
    await firstValueFrom(strategy('server').preload({ path: 'x', data: { preload: true } }, load));
    expect(loaded).toBe(false);
  });
});

describe('routes marked for preloading', () => {
  // Leaf paths only: the locale parent route matches with a `matcher`, not a `path`.
  const marked = (list = routes): string[] =>
    list.flatMap((r) => [...(r.data?.['preload'] === true ? [r.path ?? ''] : []), ...marked(r.children ?? [])]);

  it('are exactly the main public sections, never admin', () => {
    expect(marked().sort()).toEqual(['beneficiaries', 'donate', 'governance/:sub', 'library/:type', 'news', 'partners']);
    expect(routes.find((r) => r.path === 'admin')?.data?.['preload']).toBeUndefined();
  });
});
