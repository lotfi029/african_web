import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Which glyph the tile draws (doc 46 C1, doc 50 §1). */
export type FallbackKind = 'generic' | 'video' | 'audio' | 'podcast' | 'image' | 'news' | 'pdf' | 'person' | 'logo';

const GLYPHS: Record<Exclude<FallbackKind, 'generic'>, string> = {
  video: 'M9.5 7.5v9l7-4.5z',
  audio: 'M5 15v-3a7 7 0 0 1 14 0v3M5 14h3v6H5zM16 14h3v6h-3z',
  podcast: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5',
  image: 'M4 5.5h16v13H4zM8.5 10a1.5 1.5 0 1 0 0-.01M4.5 17l5-5 4 4 2.5-2 3.5 3',
  news: 'M5 5h11v14H6.5A1.5 1.5 0 0 1 5 17.5zM16 9h3v8.5a1.5 1.5 0 0 1-3 0M8 9h5M8 12.5h5M8 16h3',
  pdf: 'M7 3h7l4 4v14H7zM14 3v4h4M9.5 12.5h6M9.5 16h6',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20.5a7 7 0 0 1 14 0',
  logo: 'M4 20h16M6 20V9.5l6-4 6 4V20M10 20v-5h4v5',
};

const SQUARES = [
  { x: 14, y: 14, s: 22 },
  { x: 40, y: 40, s: 26 },
  { x: 70, y: 20, s: 16 },
  { x: 20, y: 62, s: 18 },
];

/**
 * Doc 50 §1: the tile shown wherever an image is missing (no cover, or a
 * file that failed to load) — the tinted Kufic squares with the item's type
 * glyph. It fills whatever frame it is put in, so the frame's aspect ratio
 * is kept. Decorative by default: the title beside it carries the meaning.
 * `label` makes it an image with that name, for the rare place where the
 * picture is the content (a lightbox).
 */
@Component({
  selector: 'app-thumb-fallback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'thumb-fb' },
  template: `
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" class="ph-art" [attr.role]="label() ? 'img' : null" [attr.aria-label]="label() || null" [attr.aria-hidden]="label() ? null : 'true'">
      <rect width="100" height="100" fill="var(--tint)" />
      @for (q of squares; track $index) {
        <rect [attr.x]="q.x" [attr.y]="q.y" [attr.width]="q.s" [attr.height]="q.s" fill="var(--tint-2)" />
      }
      @if (glyph(); as g) {
        <circle cx="50" cy="50" r="19" fill="var(--tint-2)" />
        <path [attr.d]="g" transform="translate(38 38)" fill="none" stroke="var(--tint)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      }
    </svg>
  `,
})
export class ThumbFallbackComponent {
  readonly kind = input<FallbackKind>('generic');
  readonly label = input<string | null | undefined>(null);
  readonly squares = SQUARES;
  readonly glyph = computed(() => {
    const k = this.kind();
    return k === 'generic' ? null : GLYPHS[k];
  });
}
