import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { formatDuration } from '../../../core/format';
import { ImgComponent, type ImgKind } from '../img/img.component';
import { IconComponent, type IconName } from '../icon/icon.component';
import type { LibraryItem, LibraryItemType } from '../../../core/api-types.public';
import type { LibrarySlug } from '../../../core/nav-data';

// LibraryItemType ('video') is singular; dict().lib is keyed by the plural
// URL slug ('videos') — this is the same mapping library-teaser.component.ts
// keeps separately, kept local here since it's the only other place that
// needs it.
const TYPE_TO_SLUG: Record<LibraryItemType, LibrarySlug> = {
  audio: 'audios',
  video: 'videos',
  podcast: 'podcasts',
  image: 'images',
};

/** Ports 05-core.js's mediaCard() — used for video cards and the home library teaser. */
@Component({
  selector: 'app-media-card',
  imports: [ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="mcard" type="button" (click)="play.emit()">
      <span class="pic">
        <app-img
          [publicId]="item().coverAsset?.publicId"
          [alt]="item().coverAsset?.alt ?? item().title"
          [width]="item().coverAsset?.widthPx ?? null"
          [height]="item().coverAsset?.heightPx ?? null"
          [kind]="placeholderKind()"
        />
        <span class="play-o"><span><app-icon name="play" /></span></span>
        <span class="badge"><app-icon [name]="typeIcon()" /> {{ typeLabel() }}</span>
        @if (duration()) {
          <span class="dur">{{ duration() }}</span>
        }
      </span>
      <span class="bd">
        <h3>{{ item().title }}</h3>
        @if (item().nativeTitle) {
          <span class="sub" [attr.dir]="nativeDir()">{{ item().nativeTitle }}</span>
        }
        <span class="sub">{{ subline() }}</span>
      </span>
    </button>
  `,
})
export class MediaCardComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly item = input.required<LibraryItem>();
  readonly nativeDir = input<'ltr' | 'rtl'>('ltr');
  readonly play = output<void>();

  readonly duration = computed(() => formatDuration(this.item().durationSeconds));

  // FR-L-04: video cards had no type badge at all — `.mcard .badge` was
  // already styled in components.css and simply never rendered. Also used
  // for the home library-teaser's "latest" grid, which mixes all four
  // types, where the label is even more useful than on the pure-video
  // library list.
  // Doc 46 C1: a card with no cover (or a dead one) shows its type's glyph.
  readonly placeholderKind = computed((): ImgKind => {
    const type = this.item().type;
    return type === 'image' ? 'generic' : type;
  });
  readonly typeIcon = computed(() => this.item().type as IconName);
  readonly typeLabel = computed(() => this.localeSvc.dict().lib[TYPE_TO_SLUG[this.item().type]]);

  readonly subline = computed(() => {
    const it = this.item();
    const dict = this.localeSvc.dict();
    const parts = [it.presenter, it.episodeNo ? `${dict.libPage.ep} ${it.episodeNo}` : null].filter(Boolean);
    return parts.join(' · ');
  });
}
