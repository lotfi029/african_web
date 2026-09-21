import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ApiService } from '../../../core/api.service';

/**
 * Images are served from /files/:publicId/:variant (outside /api/v1 — plan
 * correction 5). `publicId` null/undefined is a normal state (FR — a
 * product/partner/cover without an image yet), not an error: renders the
 * square-Kufic placeholder pattern instead of a broken <img>.
 */
@Component({
  selector: 'app-img',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (publicId()) {
      <img
        [src]="cardUrl()"
        [srcset]="srcset()"
        [attr.sizes]="sizes()"
        [alt]="alt() ?? ''"
        [attr.width]="width()"
        [attr.height]="height()"
        loading="lazy"
        decoding="async"
      />
    } @else {
      <svg viewBox="0 0 100 100" role="img" [attr.aria-label]="alt() ?? ''" class="ph-art">
        <rect width="100" height="100" fill="var(--sand-50)" />
        @for (i of placeholderSquares; track i) {
          <rect [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.s" [attr.height]="i.s" fill="var(--sand-100)" />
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

  readonly placeholderSquares = [
    { x: 14, y: 14, s: 22 },
    { x: 40, y: 40, s: 26 },
    { x: 70, y: 20, s: 16 },
    { x: 20, y: 62, s: 18 },
  ];

  readonly cardUrl = computed(() => (this.publicId() ? this.api.fileUrl(this.publicId()!, 'card') : ''));
  readonly srcset = computed(() => {
    const id = this.publicId();
    if (!id) return '';
    return `${this.api.fileUrl(id, 'thumb')} 400w, ${this.api.fileUrl(id, 'card')} 800w, ${this.api.fileUrl(id, 'full')} 1600w`;
  });
}
