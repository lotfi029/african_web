import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HeroArtComponent } from './hero-art.component';
import { ART_MAX_NAMES, ART_NARROW_PX, WAVE_LINES, drawWaves, nameFor, waveLayout } from './waves';

/** A 2D context that records what was drawn. */
function stubContext() {
  const calls = { stroke: 0, fillRect: 0, text: [] as string[], clear: 0 };
  const ctx = {
    setTransform: vi.fn(),
    clearRect: () => calls.clear++,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: () => calls.stroke++,
    fillRect: () => calls.fillRect++,
    fillText: (s: string) => calls.text.push(s),
    globalAlpha: 1,
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textAlign: 'start',
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const COLORS = { ink: '#304F50', ink2: '#BAA87E', label: '#44514F' };

describe('waves (W4, design G)', () => {
  it('draws five waves with level bars at desktop width', () => {
    const { ctx, calls } = stubContext();
    drawWaves(ctx, { width: 1200, height: 500, t: 0, names: ['الهوسا'], colors: COLORS });
    expect(calls.stroke).toBe(WAVE_LINES.length);
    expect(calls.fillRect).toBeGreaterThan(0);
    expect(waveLayout(1200)).toEqual({ lines: WAVE_LINES, bars: true });
  });

  it('draws three waves and no bars on a phone', () => {
    const { ctx, calls } = stubContext();
    drawWaves(ctx, { width: ART_NARROW_PX - 1, height: 500, t: 0, names: [], colors: COLORS });
    expect(calls.stroke).toBe(3);
    expect(calls.fillRect).toBe(0);
  });

  it('labels waves with the names like the prototype (i*2 mod n), at most nine, none without names', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'];
    expect([0, 1, 2, 3, 4].map((i) => nameFor(names, i))).toEqual(['a', 'c', 'e', 'g', 'i']);
    expect(nameFor(names, 5)).toBe(names[(5 * 2) % ART_MAX_NAMES]);
    expect(nameFor([], 0)).toBeNull();
    const { ctx, calls } = stubContext();
    drawWaves(ctx, { width: 1200, height: 500, t: 0, names: [], colors: COLORS });
    expect(calls.text).toEqual([]);
  });
});

describe('HeroArtComponent', () => {
  let reduced = false;
  let rafCount = 0;
  let cancelled: number[] = [];
  let artIds: number[] = [];
  let ioCallback: IntersectionObserverCallback | null = null;
  const disconnected: string[] = [];
  const realGetContext = HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    reduced = false;
    rafCount = 0;
    cancelled = [];
    artIds = [];
    disconnected.length = 0;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion') ? reduced : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    // Angular's zoneless scheduler also uses rAF; count only the art loop's own `frame` callback.
    let nextId = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      nextId++;
      if (cb.name === 'frame') {
        rafCount++;
        artIds.push(nextId);
      }
      return nextId;
    });
    // The art starts on idle; run that callback straight away here.
    vi.stubGlobal('requestIdleCallback', (cb: IdleRequestCallback) => {
      cb({ didTimeout: false, timeRemaining: () => 50 });
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', () => undefined);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          ioCallback = cb;
        }
        observe() {}
        disconnect() {
          disconnected.push('io');
        }
      },
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {
          disconnected.push('ro');
        }
      },
    );
    HTMLCanvasElement.prototype.getContext = (() => stubContext().ctx) as unknown as typeof realGetContext;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    HTMLCanvasElement.prototype.getContext = realGetContext;
  });

  async function mount() {
    const fixture = TestBed.createComponent(HeroArtComponent);
    fixture.componentRef.setInput('names', ['الهوسا', 'السواحيلية']);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('is decorative: aria-hidden, with the icon layer and the canvas', async () => {
    const el: HTMLElement = (await mount()).nativeElement;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList.contains('hero-art')).toBe(true);
    expect(el.querySelector('.hero-art-icons')).not.toBeNull();
    expect(el.querySelector('canvas.hero-art-waves')).not.toBeNull();
    expect(el.style.getPropertyValue('--hero-icons')).toContain('data:image/svg+xml');
  });

  it('never animates under prefers-reduced-motion', async () => {
    reduced = true;
    await mount();
    expect(rafCount).toBe(0);
  });

  it('animates otherwise, and pauses when the hero leaves the screen', async () => {
    await mount();
    expect(rafCount).toBe(1);
    ioCallback!([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
    expect(cancelled).toContain(artIds[0]);
  });

  it('cancels the frame and disconnects every observer on destroy', async () => {
    const fixture = await mount();
    fixture.destroy();
    expect(cancelled).toContain(artIds[0]);
    expect(disconnected.sort()).toEqual(['io', 'ro']);
  });
});
