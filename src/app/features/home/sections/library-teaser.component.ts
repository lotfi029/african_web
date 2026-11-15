import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { MediaCardComponent } from '../../../shared/ui/media-card/media-card.component';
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
  imports: [RouterLink, RevealOnScrollDirective, MediaCardComponent],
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
          <a class="btn btn-ghost sm" [routerLink]="['/', locale(), 'library', 'audios']">{{ dict().viewAll }} <span class="arr">→</span></a>
        </div>
        @if (visibleSlugs().length) {
          <div class="grid g4 rv stagger" appRevealOnScroll>
            @for (slug of visibleSlugs(); track slug) {
              <a class="card link" [routerLink]="['/', locale(), 'library', slug]">
                <h3>{{ dict().lib[slug] }}</h3>
                <p class="text-sm">{{ counts()[typeFor(slug)] }} {{ dict().libPage.count }}</p>
                <span class="go-i">→</span>
              </a>
            }
          </div>
        } @else {
          <p class="text-muted-sm">{{ dict().home.libEmpty }}</p>
        }
        @if (latest().length) {
          <div class="media-grid rv stagger mt-24" appRevealOnScroll>
            @for (item of latest(); track item.id) {
              <app-media-card [item]="item" (play)="onPlay(item)" />
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class LibraryTeaserComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly router = inject(Router);

  /** Book/file counts (API 021) are absent from an older API — read as 0. */
  readonly counts = input.required<Partial<Record<CountKey, number>>>();
  readonly latest = input.required<LibraryItem[]>();

  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  readonly librarySlugs = LIBRARY_TYPES;

  // A4 (docs/39 P1 item 4): a type with nothing published yet used to show
  // "0 مادة" and a bare arrow — noise, not information. Showing only the
  // types that actually have items, and one short line when every type is
  // still empty, matches library-teaser's own zero state to the hero
  // facts' (hero.component.ts).
  readonly visibleSlugs = computed(() => this.librarySlugs.filter((slug) => (this.counts()[TYPE_MAP[slug]] ?? 0) > 0));

  typeFor(slug: (typeof LIBRARY_TYPES)[number]): CountKey {
    return TYPE_MAP[slug];
  }

  // Teaser cards link through to the library list, where click-to-play is
  // actually implemented (FR-L-15) — duplicating the provider-iframe dialog
  // on the home page isn't warranted. The click used to be a bare no-op
  // (plan smaller items), which left every card's play overlay looking
  // interactive while doing nothing on activation, including from the
  // keyboard. It now sends the visitor to that item's type in the library.
  onPlay(item: LibraryItem): void {
    this.router.navigate(['/', this.locale(), 'library', SLUG_MAP[item.type]]);
  }
}
