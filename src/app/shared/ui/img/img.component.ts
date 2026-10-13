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
import { ThumbFallbackComponent, type FallbackKind } from '../thumb-fallback/thumb-fallback.component';

/** Which glyph the placeholder draws (doc 46 C1; the tile itself is ThumbFallbackComponent, doc 50 §1). */
export type ImgKind = FallbackKind;

/**
 * The responsive candidates every <app-img> offers. Exported so a
 * `<link rel="preload" imagesrcset>` (hero.component.ts, perf pass 1.2)
 * names exactly the same URLs: a preload that differs from what the
 * <img> then picks is a second download, not a head start.
 */
export function variantSrcset(urlFor: (variant: 'thumb' | 'card' | 'full') => string): string {
  return `${urlFor('thumb')} 400w, ${urlFor('card')} 800w, ${urlFor('full')} 1600w`;
}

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
  imports: [ThumbFallbackComponent],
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
        [attr.loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null"
        decoding="async"
        (error)="failed.set(true)"
      />
    } @else {
      <!-- Doc 50 §1: the same tile everywhere; decorative unless the image is the content (label). -->
      <app-thumb-fallback [kind]="kind()" [label]="placeholderLabel() ? alt() : null" />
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
  /** Above-the-fold hero/cover (doc 50 §2.5): eager, `fetchpriority=high`. Everything else stays lazy. */
  readonly priority = input(false);
  /** Name the placeholder with `alt` (role=img) — only where the picture is the content; elsewhere it is aria-hidden. */
  readonly placeholderLabel = input(false);

  /**
   * True once the file failed to load. A linkedSignal on `publicId`, so a
   * reused instance (list pages recycle rows) retries when it gets a new
   * image instead of staying on the placeholder.
   */
  readonly failed = linkedSignal({ source: this.publicId, computation: () => false });

  private readonly imgRef = viewChild<ElementRef<HTMLImageElement>>('im');

  private url(id: string, variant: 'thumb' | 'card' | 'full'): string {
    const v = this.version();
    return this.api.fileUrl(id, variant) + (v === null ? '' : `?v=${encodeURIComponent(v)}`);
  }

  readonly cardUrl = computed(() => (this.publicId() ? this.url(this.publicId()!, 'card') : ''));
  readonly srcset = computed(() => {
    const id = this.publicId();
    if (!id) return '';
    return variantSrcset((variant) => this.url(id, variant));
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
