import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { LibraryPlayerService } from '../../../core/library-player.service';
import { formatDuration } from '../../../core/format';
import { ImgComponent, type ImgKind } from '../img/img.component';
import { IconComponent } from '../icon/icon.component';
import type { LibraryFeedRow, LibraryItem } from '../../../core/api-types.public';

type CardType = 'audio' | 'video' | 'podcast' | 'image' | 'book' | 'file';

/** Cover shape per type (one type per tab); the "all" tab uses one shape so rows line up. */
const RATIO: Record<CardType, string> = { audio: '1 / 1', podcast: '1 / 1', video: '16 / 9', image: '4 / 3', book: '3 / 4', file: '16 / 9' };
const KIND: Record<CardType, ImgKind> = { audio: 'audio', podcast: 'podcast', video: 'video', image: 'image', book: 'pdf', file: 'pdf' };

/**
 * Library redesign (option D): one card for every library type — cover,
 * language chip, title, the item's own-language title and who presented or
 * wrote it. The whole card is the link to the item's page (one large tap
 * target); audio and podcast cards also carry a play button, a sibling of
 * the link laid over the cover (never a button inside an <a>), that plays in
 * the site-wide player without leaving the list.
 */
@Component({
  selector: 'app-library-card',
  imports: [RouterLink, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .lc { position: relative; height: 100%; display: flex; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r2); overflow: hidden; box-shadow: var(--sh-1); transition: border-color 0.25s var(--ease), box-shadow 0.25s var(--ease), transform 0.25s var(--ease); }
    .lc:hover { border-color: var(--accent-line); box-shadow: var(--sh-2); transform: translateY(-3px); }
    .lc:focus-within { box-shadow: var(--sh-2), var(--ring); }
    .lc.on { border: 2px solid var(--accent); }
    .lc-a { flex: 1; display: flex; flex-direction: column; color: inherit; text-decoration: none; border-radius: inherit; }
    .lc-a:focus-visible { outline: none; }
    .lc-pic { position: relative; display: block; background: var(--tint); overflow: hidden; }
    .lc-pic app-img, .lc-pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .lc-ic { position: absolute; inset: 0; display: grid; place-items: center; color: var(--accent); }
    .lc-ic app-icon { width: 40px; height: 40px; }
    .lc-dur { position: absolute; top: 10px; inset-inline-end: 10px; background: rgba(27, 46, 46, 0.86); color: #fff; font-size: 0.75rem; border-radius: 6px; padding: 2px 7px; }
    .lc-play { position: absolute; z-index: 2; top: 10px; inset-inline-start: 10px; width: 48px; height: 48px; border-radius: 50%; border: 0; background: #fff; color: var(--teal-900); display: grid; place-items: center; cursor: pointer; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25); }
    .lc-play app-icon { width: 18px; height: 18px; }
    .lc-play:focus-visible { outline: none; box-shadow: var(--ring); }
    .lc-bd { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 5px; flex: 1; }
    .lc-tags { display: flex; gap: 6px; flex-wrap: wrap; }
    .lc-tag { font-size: 0.75rem; font-weight: 600; border-radius: 999px; padding: 2px 10px; color: var(--sand-text); background: var(--tint); }
    .lc-tag.type { color: var(--accent); background: var(--accent-bg); }
    .lc-t { margin: 0; font-size: 1rem; line-height: 1.55; color: var(--heading); }
    .lc-a:hover .lc-t { color: var(--accent); }
    .lc-nat { font-size: 0.86rem; color: var(--text-2); }
    .lc-by { font-size: 0.84rem; color: var(--muted); margin-top: auto; padding-top: 4px; }
    @media (prefers-reduced-motion: reduce) { .lc, .lc:hover { transition: none; transform: none; } }
  `,
  template: `
    @let r = row();
    <article class="lc" [class.on]="playing()">
      <a class="lc-a" [routerLink]="link()">
        <span class="lc-pic" [style.aspect-ratio]="ratio()">
          @if (r.coverAsset; as cover) {
            <app-img [publicId]="cover.publicId" alt="" [width]="cover.widthPx" [height]="cover.heightPx" [kind]="kind()" sizes="(min-width: 1100px) 280px, (min-width: 640px) 45vw, 92vw" />
          } @else if (r.kind === 'document' && r.fileAsset?.previewReady) {
            <app-img [publicId]="r.fileAsset!.publicId" alt="" kind="pdf" sizes="(min-width: 1100px) 280px, 45vw" />
          } @else {
            <span class="lc-ic" aria-hidden="true"><app-icon [name]="icon()" /></span>
          }
          @if (duration(); as d) {
            <!-- LTR on an inner span: on the badge itself it would flip its own inset-inline-end into the play button. -->
            <span class="lc-dur"><span dir="ltr">{{ d }}</span></span>
          }
        </span>
        <span class="lc-bd">
          <span class="lc-tags">
            @if (showType()) {
              <span class="lc-tag type">{{ typeLabel() }}</span>
            }
            @if (languageLabel(); as lang) {
              <span class="lc-tag">{{ lang }}</span>
            }
          </span>
          <h3 class="lc-t">{{ r.title }}</h3>
          @if (r.kind === 'item' && r.nativeTitle) {
            <span class="lc-nat" [attr.dir]="nativeDir()">{{ r.nativeTitle }}</span>
          }
          @if (byline(); as by) {
            <span class="lc-by">{{ by }}</span>
          }
        </span>
      </a>
      <!-- A sibling of the link, never inside it: plays in the site-wide player. -->
      @if (playable(); as item) {
        <button type="button" class="lc-play" [attr.aria-label]="playLabel()" [attr.aria-pressed]="playing()" (click)="player.toggle(item)">
          <app-icon [name]="playing() ? 'pause' : 'play'" />
        </button>
      }
    </article>
  `,
})
export class LibraryCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly player = inject(LibraryPlayerService);

  readonly row = input.required<LibraryFeedRow>();
  /** The content language's own name (from /languages), shown as a chip. */
  readonly languageLabel = input<string | null>(null);
  readonly nativeDir = input<'ltr' | 'rtl'>('ltr');
  /** The "all" tab: show the type chip and use one cover shape for every card. */
  readonly mixed = input(false);

  private readonly dict = this.localeSvc.dict;
  readonly type = computed(() => this.row().type as CardType);
  readonly ratio = computed(() => (this.mixed() ? '4 / 3' : RATIO[this.type()]));
  readonly kind = computed(() => KIND[this.type()]);
  readonly icon = computed(() => {
    const icons = { audio: 'audio', podcast: 'podcast', video: 'video', image: 'image', book: 'book', file: 'file' } as const;
    return icons[this.type()];
  });
  readonly showType = this.mixed;
  readonly typeLabel = computed(() => this.dict().lib2.types[this.type()]);

  readonly link = computed(() => {
    const r = this.row();
    return ['/', this.localeSvc.locale(), 'library', r.kind === 'item' ? 'item' : 'doc', r.slug];
  });

  readonly duration = computed(() => {
    const r = this.row();
    return r.kind === 'item' ? formatDuration(r.durationSeconds) : '';
  });

  readonly byline = computed(() => {
    const r = this.row();
    const lp = this.dict().lib2;
    if (r.kind === 'document') return r.author ? `${lp.author}: ${r.author}` : null;
    if (r.type === 'podcast' && (r.series || r.episodeNo)) {
      return [r.series, r.episodeNo ? lp.ep.replace('{n}', String(r.episodeNo)) : null].filter(Boolean).join(' · ');
    }
    return r.presenter ? `${lp.by}: ${r.presenter}` : null;
  });

  /** Audio and podcast items with a usable provider embed play in place. */
  readonly playable = computed<LibraryItem | null>(() => {
    const r = this.row();
    if (r.kind !== 'item' || (r.type !== 'audio' && r.type !== 'podcast')) return null;
    return this.player.canPlay(r) ? r : null;
  });
  readonly playing = computed(() => {
    const r = this.row();
    return r.kind === 'item' && this.player.item()?.id === r.id;
  });
  readonly playLabel = computed(() => (this.playing() ? this.dict().lib2.pause : this.dict().lib2.play).replace('{title}', this.row().title));
}
