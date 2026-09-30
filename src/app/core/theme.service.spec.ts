import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

// docs/42 Phase 4: default system; light/dark set data-theme and are stored;
// choosing system again removes both; cycle is light → dark → system; the
// device setting is followed live; a throwing storage never breaks it.
describe('ThemeService', () => {
  let listeners: Array<(e: { matches: boolean }) => void>;
  let deviceDark: boolean;

  beforeEach(() => {
    listeners = [];
    deviceDark = false;
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('dark') ? deviceDark : false,
      addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    }));
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#FFFFFF';
    document.head.appendChild(meta);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.head.querySelector('meta[name="theme-color"]')?.remove();
    document.documentElement.removeAttribute('data-theme');
    localStorage.clear();
  });

  function create(): ThemeService {
    const svc = TestBed.inject(ThemeService);
    TestBed.tick();
    return svc;
  }
  const root = () => TestBed.inject(DOCUMENT).documentElement;
  const themeColor = () => document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content');

  it('defaults to system: no data-theme, nothing stored', () => {
    const svc = create();
    expect(svc.choice()).toBe('system');
    expect(root().hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('dark sets data-theme, stores it and updates theme-color', () => {
    const svc = create();
    svc.set('dark');
    TestBed.tick();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(themeColor()).toBe('#0E1716');
  });

  it('choosing system again removes the attribute and the stored value', () => {
    const svc = create();
    svc.set('light');
    TestBed.tick();
    svc.set('system');
    TestBed.tick();
    expect(root().hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('cycles light → dark → system → light', () => {
    const svc = create();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      svc.cycle();
      seen.push(svc.choice());
    }
    expect(seen).toEqual(['light', 'dark', 'system', 'light']);
  });

  it('restores a stored choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(create().choice()).toBe('dark');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(create().choice()).toBe('system');
  });

  it('follows the device live while on system', () => {
    deviceDark = true;
    const svc = create();
    expect(svc.effective()).toBe('dark');
    expect(themeColor()).toBe('#0E1716');
    for (const fn of listeners) fn({ matches: false });
    TestBed.tick();
    expect(svc.effective()).toBe('light');
    expect(themeColor()).toBe('#FFFFFF');
  });

  it('keeps working when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const svc = create();
    expect(svc.choice()).toBe('system');
    expect(() => svc.set('dark')).not.toThrow();
    TestBed.tick();
    expect(svc.choice()).toBe('dark');
    expect(root().getAttribute('data-theme')).toBe('dark');
  });
});
