/**
 * W4 (design G): the "voices" layer behind the home hero — slow sound
 * waves with recorder-style level bars, each carrying a language name.
 * Ported from the prototype's `drawWaves()` (designs/darafrica-variants.html).
 * Pure drawing: no timers, no DOM reads, so it can be tested with a stub
 * context; HeroArtComponent owns the loop, sizing and colours.
 */

/** Medium strength, as chosen (prototype: BGOP.m.g 0.09 × 2.2). Light ≈ 0.12, strong ≈ 0.3. */
export const ART_OPACITY = 0.2;

/** Below this width: 3 waves instead of 5, and no level bars. */
export const ART_NARROW_PX = 600;

/** At most this many language names ride the waves. */
export const ART_MAX_NAMES = 9;

export interface WaveColors {
  /** `--art-ink`: teal (lightened in dark mode). */
  ink: string;
  /** `--art-ink-2`: sand. */
  ink2: string;
  /** `--text-2`: the language names. */
  label: string;
}

interface WaveLine {
  amp: number;
  freq: number;
  speed: number;
  /** Baseline, as a fraction of the height. */
  y: number;
  width: number;
  color: keyof Pick<WaveColors, 'ink' | 'ink2'>;
}

/** The prototype's five lines, top to bottom. */
export const WAVE_LINES: readonly WaveLine[] = [
  { amp: 26, freq: 0.012, speed: 0.4, y: 0.28, width: 2, color: 'ink' },
  { amp: 18, freq: 0.02, speed: -0.55, y: 0.42, width: 1.5, color: 'ink2' },
  { amp: 34, freq: 0.008, speed: 0.3, y: 0.58, width: 2.5, color: 'ink' },
  { amp: 14, freq: 0.028, speed: -0.7, y: 0.72, width: 1.2, color: 'ink2' },
  { amp: 22, freq: 0.016, speed: 0.5, y: 0.86, width: 1.6, color: 'ink' },
];

/** On a phone: three of the five, spread over the same height. */
const NARROW_LINES: readonly WaveLine[] = [WAVE_LINES[0], WAVE_LINES[2], WAVE_LINES[4]];

export interface DrawWavesOptions {
  /** CSS pixels (the context is already scaled for the device pixel ratio). */
  width: number;
  height: number;
  /** Milliseconds; 0 for the still frame. */
  t: number;
  names: readonly string[];
  colors: WaveColors;
  opacity?: number;
}

/** The lines to draw at this width, and whether they get level bars. */
export function waveLayout(width: number): { lines: readonly WaveLine[]; bars: boolean } {
  return width < ART_NARROW_PX ? { lines: NARROW_LINES, bars: false } : { lines: WAVE_LINES, bars: true };
}

/** Which name line `i` carries: the prototype's `LANGN[i*2 % n]`, or none without names. */
export function nameFor(names: readonly string[], i: number): string | null {
  const list = names.slice(0, ART_MAX_NAMES);
  return list.length ? list[(i * 2) % list.length] : null;
}

export function drawWaves(c: CanvasRenderingContext2D, o: DrawWavesOptions): void {
  const { width: W, height: H, t, colors } = o;
  const op = o.opacity ?? ART_OPACITY;
  const { lines, bars } = waveLayout(W);
  c.clearRect(0, 0, W, H);
  lines.forEach((L, i) => {
    const color = colors[L.color];
    c.beginPath();
    c.lineWidth = L.width;
    c.strokeStyle = color;
    c.globalAlpha = op * 1.6;
    for (let x = 0; x <= W; x += 4) {
      const env = 0.55 + 0.45 * Math.sin(x * 0.004 + i);
      const y = L.y * H + Math.sin(x * L.freq + t * 0.001 * L.speed + i) * L.amp * env;
      if (x) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();

    if (bars) {
      // Level bars, like a recorder's meter, at intervals along the line.
      c.globalAlpha = op * 1.1;
      c.fillStyle = color;
      for (let x = 40 + i * 37; x < W; x += 180) {
        const h = 6 + Math.abs(Math.sin(x * 0.05 + t * 0.002 * L.speed)) * L.amp * 0.8;
        c.fillRect(x, L.y * H - h / 2, 3, h);
      }
    }

    const name = nameFor(o.names, i);
    if (name) {
      c.globalAlpha = op * 2;
      c.fillStyle = colors.label;
      c.font = '500 12px "IBM Plex Sans Arabic", sans-serif';
      c.textAlign = 'center';
      const lx = (((i * 211 + t * 0.02 * L.speed) % W) + W) % W;
      c.fillText(name, lx, L.y * H - L.amp - 10);
    }
  });
  c.globalAlpha = 1;
}
