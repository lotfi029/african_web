import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, afterNextRender, effect, inject, input, viewChild } from '@angular/core';
import { LIBRARY_ICONS_MASK_URL } from './library-icons.svg';
import { type WaveColors, drawWaves } from './waves';

/** At most ~30 fps: the motion is slow, so this is invisible and halves the work. */
const FRAME_MS = 33;

/**
 * W4 — background art G ("voices + icons"), behind the home hero only
 * (docs/darafrica-design-implementation-plan.md §3). Two decorative layers:
 * the library icon tile as a CSS mask, and a <canvas> of slow sound waves
 * carrying language names (waves.ts).
 *
 * Server: renders the host and an empty canvas, nothing else, so hydration
 * has nothing to mismatch. The mask URL is set through `element.style` in
 * the browser, not as a host style binding: the CSP's style-src is
 * nonce-only, so a server-rendered `style="…"` attribute would be blocked.
 *
 * Browser: starts when the browser is first idle after hydration. The loop
 * runs only while the hero is on screen and the tab is visible, at most 30 fps. Under prefers-reduced-motion it draws one still
 * frame and never animates. Colours come from the theme tokens and are
 * re-read when the theme changes, not per frame.
 */
@Component({
  selector: 'app-hero-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hero-art', 'aria-hidden': 'true' },
  template: `<span class="hero-art-icons"></span><canvas #cv class="hero-art-waves"></canvas>`,
})
export class HeroArtComponent {
  /** Language names for the waves (the hero passes the published languages, at most 9 used). */
  readonly names = input<readonly string[]>([]);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly document = inject(DOCUMENT);
  /** Set once the browser side has started; redraws a still frame on demand. */
  private redraw: (() => void) | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Started once the browser is idle, not straight after the first render:
    // the setup (style and layout reads, sizing the canvas) otherwise lands
    // inside the hydration task, which is already the page's longest, and
    // Lighthouse counted it as blocking time. The art is decorative, so a
    // short delay costs nothing visible.
    afterNextRender(() => {
      const win = this.document.defaultView;
      if (!win) return;
      let destroyed = false;
      let cancel: () => void;
      const go = () => {
        if (!destroyed) this.start(destroyRef);
      };
      if (typeof win.requestIdleCallback === 'function') {
        const id = win.requestIdleCallback(go, { timeout: 2_000 });
        cancel = () => win.cancelIdleCallback?.(id);
      } else {
        const id = win.setTimeout(go, 300);
        cancel = () => win.clearTimeout(id);
      }
      destroyRef.onDestroy(() => {
        destroyed = true;
        cancel();
      });
    });
    // New names (another locale's payload): the running loop picks them up
    // on its next frame; a still frame needs an explicit redraw.
    effect(() => {
      this.names();
      this.redraw?.();
    });
  }

  private start(destroyRef: DestroyRef): void {
    const doc = this.document;
    const win = doc.defaultView;
    const host = this.host.nativeElement;
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    host.style.setProperty('--hero-icons', LIBRARY_ICONS_MASK_URL);
    if (!win || !ctx) return;

    const reducedMq = win.matchMedia('(prefers-reduced-motion: reduce)');
    const darkMq = win.matchMedia('(prefers-color-scheme: dark)');
    let width = 0;
    let height = 0;
    let colors = readColors();
    let onScreen = true;
    let raf = 0;
    let last = -Infinity;
    let lastT = 0;

    function readColors(): WaveColors {
      const css = win!.getComputedStyle(doc.documentElement);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      return { ink: v('--art-ink', '#304F50'), ink2: v('--art-ink-2', '#BAA87E'), label: v('--text-2', '#44514F') };
    }
    const fit = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(win.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (t: number) => {
      lastT = t;
      if (width && height) drawWaves(ctx, { width, height, t, names: this.names(), colors });
    };
    const running = () => !reducedMq.matches && onScreen && !doc.hidden;
    const frame = (now: number) => {
      raf = 0;
      if (now - last >= FRAME_MS) {
        last = now;
        draw(now);
      }
      schedule();
    };
    const schedule = () => {
      if (running() && !raf) raf = win.requestAnimationFrame(frame);
    };
    const update = () => {
      if (running()) return schedule();
      if (raf) win.cancelAnimationFrame(raf);
      raf = 0;
      if (reducedMq.matches) draw(0);
    };
    const recolor = () => {
      colors = readColors();
      draw(lastT);
    };

    fit();
    draw(0);
    this.redraw = () => draw(lastT);

    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      update();
    });
    io.observe(host);
    const ro = new ResizeObserver(() => {
      fit();
      draw(lastT);
    });
    ro.observe(host);
    // theme-toggle / theme-init.js set data-theme on <html>.
    const mo = new MutationObserver(recolor);
    mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    doc.addEventListener('visibilitychange', update);
    reducedMq.addEventListener('change', update);
    darkMq.addEventListener('change', recolor);
    update();

    destroyRef.onDestroy(() => {
      if (raf) win.cancelAnimationFrame(raf);
      raf = 0;
      this.redraw = null;
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      doc.removeEventListener('visibilitychange', update);
      reducedMq.removeEventListener('change', update);
      darkMq.removeEventListener('change', recolor);
    });
  }
}
