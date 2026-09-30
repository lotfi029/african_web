import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { formatDate, formatDuration } from '../../../core/format';
import { IconComponent } from '../icon/icon.component';
import { ImgComponent } from '../img/img.component';
import type { LibraryItem } from '../../../core/api-types.public';

/** Ports 05-core.js's audio/podcast row (`.arow`) — used by the library list. */
@Component({
  selector: 'app-audio-row',
  imports: [IconComponent, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="arow" type="button" (click)="play.emit()">
      <!-- Doc 46 C2: the cover (thumb variant) under the 44px play button;
           the audio/podcast placeholder when there's none or it's gone. -->
      <span class="acov">
        <app-img [publicId]="item().coverAsset?.publicId" alt="" sizes="56px" [kind]="item().type === 'podcast' ? 'podcast' : 'audio'" />
        <span class="pbtn"><app-icon name="play" /></span>
      </span>
      <span class="atx">
        <b>{{ item().title }}</b>
        @if (item().nativeTitle) {
          <span [attr.dir]="nativeDir()">{{ item().nativeTitle }}</span>
        }
        <span>{{ subline() }}</span>
      </span>
      <span class="dur">{{ duration() }}</span>
    </button>
  `,
})
export class AudioRowComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly item = input.required<LibraryItem>();
  readonly showEpisode = input(false);
  readonly nativeDir = input<'ltr' | 'rtl'>('ltr');
  // The item only carries a bare language *code* — the display name comes
  // from /languages, which this row has no access to on its own; the
  // parent (library-list.component.ts) already builds an equivalent
  // code -> direction map for `nativeDir`, so it passes the resolved label
  // down the same way.
  readonly languageLabel = input<string | null>(null);
  readonly play = output<void>();

  readonly duration = computed(() => formatDuration(this.item().durationSeconds));

  // FR-L-03: presenter, language and date, in addition to the episode
  // number podcast rows already had — the row previously omitted language
  // and date entirely.
  readonly subline = computed(() => {
    const it = this.item();
    const dict = this.localeSvc.dict();
    // A1: read the current locale here (not aliased to a class field, since
    // this is already inside a computed) so an Arabic row's date reads
    // Arabic month names instead of English.
    const locale = this.localeSvc.locale();
    const parts = [
      it.presenter,
      this.languageLabel(),
      it.publishedOn ? formatDate(it.publishedOn, locale) : null,
      this.showEpisode() && it.episodeNo ? `${dict.libPage.ep} ${it.episodeNo}` : null,
    ].filter(Boolean);
    return parts.join(' · ');
  });
}
