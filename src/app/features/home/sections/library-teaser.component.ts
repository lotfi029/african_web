import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ImgComponent, type ImgKind } from '../../../shared/ui/img/img.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { LIBRARY_TYPES } from '../../../core/nav-data';
import type { LibraryDocumentType, LibraryItem, LibraryItemType } from '../../../core/api-types.public';

type CountKey = LibraryItemType | LibraryDocumentType;
const TYPE_MAP: Record<(typeof LIBRARY_TYPES)[number], CountKey> = {
  audios: 'audio',
  videos: 'video',
  podcasts: 'podcast',
  images: 'image',
  books: 'book',
  files: 'file',
};
const SLUG_MAP: Record<LibraryItemType, (typeof LIBRARY_TYPES)[number]> = {
  audio: 'audios',
  video: 'videos',
  podcast: 'podcasts',
  image: 'images',
};

@Component({
  selector: 'app-home-library-teaser',
  imports: [RouterLink, RevealOnScrollDirective, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().nav.library }}</span>
            <h2 class="h2">{{ dict().home.libT }}</h2>
            <p class="lede">{{ dict().home.libL }}</p>
          </div>
          <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'library', 'audios']">{{ dict().home.browseLib }} <span class="arr">→</span></a>
        </div>
        <!-- Migration 023: the first item is the featured one (or the newest)
             — the section's main card; the rest are a compact list. -->
        @if (main(); as m) {
          <div class="hl-split rv" appRevealOnScroll>
            <a class="hl-main" [routerLink]="['/', locale(), 'library', slugOf(m)]">
              <span class="pic">
                <app-img [publicId]="m.coverAsset?.publicId" [alt]="m.coverAsset?.alt ?? ''" [width]="m.coverAsset?.widthPx ?? null" [height]="m.coverAsset?.heightPx ?? null" sizes="(min-width: 1000px) 640px, 100vw" [kind]="kindOf(m)" />
                <span class="badge"><app-icon [name]="m.type" /> {{ dict().lib[slugOf(m)] }}</span>
              </span>
              <span class="bd">
                <span class="kick">{{ dict().home.featured }}</span>
                <h3>{{ m.title }}</h3>
                @if (m.nativeTitle) {
                  <span class="sub" dir="auto">{{ m.nativeTitle }}</span>
                }
                @if (m.presenter) {
                  <span class="sub">{{ m.presenter }}</span>
                }
              </span>
            </a>
            @if (rest().length) {
              <ol class="hl-list">
                @for (item of rest(); track item.id) {
                  <li>
                    <a [routerLink]="['/', locale(), 'library', slugOf(item)]">
                      <span class="th"><app-img [publicId]="item.coverAsset?.publicId" alt="" [width]="item.coverAsset?.widthPx ?? null" [height]="item.coverAsset?.heightPx ?? null" sizes="96px" [kind]="kindOf(item)" /></span>
                      <span>
                        <b>{{ item.title }}</b>
                        <span class="sub">{{ dict().lib[slugOf(item)] }}@if (item.presenter) { · {{ item.presenter }} }</span>
                      </span>
                    </a>
                  </li>
                }
              </ol>
            }
          </div>
        }
        @if (visibleSlugs().length) {
          <div class="hl-chips">
            @for (slug of visibleSlugs(); track slug) {
              <a [routerLink]="['/', locale(), 'library', slug]">{{ dict().lib[slug] }} <span>{{ counts()[typeFor(slug)] }}</span></a>
            }
          </div>
        } @else {
          <p class="text-muted-sm">{{ dict().home.libEmpty }}</p>
        }
      </div>
    </section>
  `,
})
export class LibraryTeaserComponent {
  private readonly localeSvc = inject(LocaleService);

  /** Book/file counts (API 021) are absent from an older API — read as 0. */
  readonly counts = input.required<Partial<Record<CountKey, number>>>();
  readonly latest = input.required<LibraryItem[]>();

  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly librarySlugs = LIBRARY_TYPES;

  readonly main = computed(() => this.latest()[0] ?? null);
  readonly rest = computed(() => this.latest().slice(1, 6));

  // A4 (docs/39 P1 item 4): only the types that actually have items.
  readonly visibleSlugs = computed(() => this.librarySlugs.filter((slug) => (this.counts()[TYPE_MAP[slug]] ?? 0) > 0));

  typeFor(slug: (typeof LIBRARY_TYPES)[number]): CountKey {
    return TYPE_MAP[slug];
  }

  /** Cards open the item's type in the library, where click-to-play lives (FR-L-15). */
  slugOf(item: LibraryItem): (typeof LIBRARY_TYPES)[number] {
    return SLUG_MAP[item.type];
  }

  kindOf(item: LibraryItem): ImgKind {
    return item.type === 'image' ? 'generic' : item.type;
  }
}
