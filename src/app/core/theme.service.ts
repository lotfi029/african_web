import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** Same key public/theme-init.js reads before first paint. */
export const THEME_STORAGE_KEY = 'theme';
/** The browser-chrome colour per theme — the two `--bg` values in tokens.css. */
const THEME_COLOR: Record<Theme, string> = { light: '#FFFFFF', dark: '#0E1716' };
const CYCLE: readonly ThemeChoice[] = ['light', 'dark', 'system'];

/**
 * docs/42 Phase 4 — the visitor's theme choice after bootstrap
 * (public/theme-init.js handles the moment before it).
 *
 * - Default `system`: no `data-theme` attribute, so tokens.css's
 *   prefers-color-scheme copy of the dark values decides, live.
 * - `light`/`dark` set `data-theme` on <html> and are remembered in
 *   localStorage; choosing `system` again removes the stored value.
 * - `effective` is what's actually showing — for `system`, the device
 *   setting, followed live through a matchMedia listener — so the toggle's
 *   icon and `<meta name="theme-color">` are always right.
 *
 * Touches the DOM, storage and matchMedia only in the browser. The server
 * renders `system` and never varies the HTML per visitor (the HTML is
 * `private, no-store` anyway — docs/42 §4.3 on why not a cookie).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly choice = signal<ThemeChoice>(this.readStored());
  private readonly systemDark = signal(false);
  readonly effective = computed<Theme>(() => {
    const choice = this.choice();
    return choice === 'system' ? (this.systemDark() ? 'dark' : 'light') : choice;
  });

  constructor() {
    if (!this.isBrowser) return;
    const query = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (query) {
      this.systemDark.set(query.matches);
      query.addEventListener?.('change', (event) => this.systemDark.set(event.matches));
    }
    effect(() => this.apply(this.choice(), this.effective()));
  }

  /** light → dark → system → light … */
  cycle(): void {
    this.set(CYCLE[(CYCLE.indexOf(this.choice()) + 1) % CYCLE.length]);
  }

  set(choice: ThemeChoice): void {
    this.choice.set(choice);
    if (!this.isBrowser) return;
    try {
      if (choice === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, choice);
    } catch {
      // Storage blocked: the choice holds for this page view only.
    }
  }

  private readStored(): ThemeChoice {
    if (!this.isBrowser) return 'system';
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  }

  private apply(choice: ThemeChoice, effective: Theme): void {
    const root = this.document.documentElement;
    if (choice === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', choice);
    this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[effective]);
  }
}
