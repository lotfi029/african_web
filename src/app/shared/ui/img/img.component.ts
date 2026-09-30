import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { ApiService } from '../../../core/api.service';

/** Which glyph the placeholder draws over the Kufic squares (doc 46 C1). */
export type ImgKind = 'generic' | 'video' | 'audio' | 'podcast' | 'pdf' | 'person' | 'logo';

// 24-unit stroke paths, drawn centred in the 100×100 placeholder.
const GLYPHS: Record<Exclude<ImgKind, 'generic'>, string> = {
  video: 'M9.5 7.5v9l7-4.5z',
  audio: 'M5 15v-3a7 7 0 0 1 14 0v3M5 14h3v6H5zM16 14h3v6h-3z',
  podcast: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5',
  pdf: 'M7 3h7l4 4v14H7zM14 3v4h4M9.5 12.5h6M9.5 16h6',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20.5a7 7 0 0 1 14 0',
  logo: 'M4 20h16M6 20V9.5l6-4 6 4V20M10 20v-5h4v5',
};

/**
 * Images are served from /files/:publicId/:variant (outside /api/v1 — plan
 * correction 5). `publicId` null/undefined is a normal state (FR — a
 * product/partner/cover without an image yet), not an error: renders the
 * square-Kufic placeholder pattern instead of a broken <img>.
 *
 * Doc 46 C1: a file that 404s (production has rows whose files are gone)
 * renders the same placeholder, never the browser's broken-image icon.
 */
@Component({
  selector: 'app-img',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (publicId() && !failed()) {
      <img
        #im
        [src]="cardUrl()"
        [srcset]="srcset()"
        [attr.sizes]="sizes()"
        [alt]="alt() ?? ''"
        [attr.width]="width()"
        [attr.height]="height()"
        loading="lazy"
        decoding="async"
        (error)="failed.set(true)"
      />
    } @else {
      <svg viewBox="0 0 100 100" role="img" [attr.aria-label]="alt() ?? ''" class="ph-art">
        <rect width="100" height="100" fill="var(--tint)" />
        @for (i of placeholderSquares; track i) {
          <rect [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.s" [attr.height]="i.s" fill="var(--tint-2)" />
        }
        @if (glyph(); as g) {
          <circle cx="50" cy="50" r="19" fill="var(--tint-2)" />
          <path
            [attr.d]="g"
            transform="translate(38 38)"
            fill="none"
            stroke="var(--tint)"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        }
      </svg>
    }
  `,
})
export class ImgComponent {
  private readonly api = inject(ApiService);

  readonly publicId = input<string | null | undefined>(null);
  readonly alt = input<string | null | undefined>(null);
  // Every MediaAsset already carries these (plan W2-4) — without them the
  // browser has no intrinsic size to reserve before the image loads, which
  // is exactly what causes layout shift. `[attr.width]`/`[attr.height]`
  // simply omit the attribute when null, so a caller with no size data on
  // hand (there shouldn't be any left after this change) degrades safely.
  readonly width = input<number | null>(null);
  readonly height = input<number | null>(null);
  // An input, not a hardcoded attribute (plan M5): the old fixed value
  // ("(min-width:980px) 33vw, (min-width:640px) 50vw, 100vw") assumed
  // every <app-img> sits in a 3-up card grid, which is wrong wherever it
  // doesn't — a governance member's small avatar or a meeting attachment
  // thumbnail both used to claim the same width as a full card, so the
  // browser picked the 800w `card` variant (srcset below) for something
  // rendered at a fraction of that size. Kept as the default so every
  // other call site (the actual card grids this value was written for)
  // needs no change.
  readonly sizes = input('(min-width: 980px) 33vw, (min-width: 640px) 50vw, 100vw');
  /** Cache-buster appended as `?v=` (doc 46 C3): a PDF's preview is
   * replaced under the same URL and cached for an hour, so the admin shows
   * a freshly uploaded one with a new version. */
  readonly version = input<string | number | null>(null);
  /** Placeholder glyph; the box and the squares are the same for every kind. */
  readonly kind = input<ImgKind>('generic');

  /**
   * True once the file failed to load. A linkedSignal on `publicId`, so a
   * reused instance (list pages recycle rows) retries when it gets a new
   * image instead of staying on the placeholder.
   */
  readonly failed = linkedSignal({ source: this.publicId, computation: () => false });

  private readonly imgRef = viewChild<ElementRef<HTMLImageElement>>('im');

  readonly placeholderSquares = [
    { x: 14, y: 14, s: 22 },
    { x: 40, y: 40, s: 26 },
    { x: 70, y: 20, s: 16 },
    { x: 20, y: 62, s: 18 },
  ];

  readonly glyph = computed(() => {
    const k = this.kind();
    return k === 'generic' ? null : GLYPHS[k];
  });

  private url(id: string, variant: 'thumb' | 'card' | 'full'): string {
    const v = this.version();
    return this.api.fileUrl(id, variant) + (v === null ? '' : `?v=${encodeURIComponent(v)}`);
  }

  readonly cardUrl = computed(() => (this.publicId() ? this.url(this.publicId()!, 'card') : ''));
  readonly srcset = computed(() => {
    const id = this.publicId();
    if (!id) return '';
    return `${this.url(id, 'thumb')} 400w, ${this.url(id, 'card')} 800w, ${this.url(id, 'full')} 1600w`;
  });

  constructor() {
    // `error` doesn't bubble, so hydration's event replay never sees an
    // image that failed while the SSR HTML was loading. Check once after the
    // first client render instead.
    afterNextRender(() => this.catchEarlyFailure());
  }

  /**
   * Marks the image failed only if the browser actually tried to load it:
   * a lazy image below the fold can report `complete` with a zero width
   * before it has started, and must not be swapped for the placeholder.
   */
  catchEarlyFailure(): void {
    const img = this.imgRef()?.nativeElement;
    if (img && img.currentSrc && img.complete && img.naturalWidth === 0) this.failed.set(true);
  }
}
