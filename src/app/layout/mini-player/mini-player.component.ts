import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { LibraryPlayerService } from '../../core/library-player.service';

/**
 * Library redesign (option D): the bar at the bottom of the public site
 * that plays an audio item or podcast episode and keeps playing while the
 * visitor browses and filters the library. Mounted once in the shell.
 *
 * The provider's own player sits in the bar (SoundCloud / Spotify / YouTube
 * embeds — the association hosts no media), so its controls are the real
 * ones; the bar adds the title, a link to the item's page and a close button.
 * The iframe src is only ever built from `embedUrl` through safeEmbedUrl
 * (LibraryPlayerService) — never from `sourceUrl` (D-12).
 */
@Component({
  selector: 'app-mini-player',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { position: sticky; bottom: 0; z-index: 40; display: block; }
    .mp { padding: 0; background: var(--teal-900); color: #fff; border-top: 3px solid var(--sand); box-shadow: 0 -12px 30px -18px rgba(0, 0, 0, 0.5); }
    .mp-in { max-width: 1200px; margin: 0 auto; padding: 10px 16px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .mp-tx { flex: 1 1 200px; min-width: 0; display: flex; flex-direction: column; }
    .mp-tx small { color: #bcc8c5; font-size: 0.78rem; }
    .mp-tx a { color: #fff; font-weight: 600; text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mp-tx a:hover { color: var(--sand); }
    .mp-frame { flex: 2 1 320px; min-width: 0; height: 80px; border-radius: 10px; overflow: hidden; background: #000; }
    .mp-frame.video { height: 120px; flex: 0 0 214px; }
    .mp-frame iframe { width: 100%; height: 100%; border: 0; display: block; }
    .mp-x { width: 44px; height: 44px; border-radius: 50%; border: 1px solid #3d6161; background: transparent; color: #fff; font: inherit; font-size: 1.3rem; cursor: pointer; flex: none; }
    .mp-x:hover, .mp-x:focus-visible { background: #24403f; }
    @media (max-width: 599.98px) { .mp-frame, .mp-frame.video { flex: 1 1 100%; height: 80px; } }
  `,
  template: `
    @if (player.item(); as item) {
      @if (safeSrc(); as src) {
        <section class="mp" role="region" [attr.aria-label]="dict().lib2.player">
          <div class="mp-in">
            <div class="mp-tx">
              <small>{{ dict().lib2.nowPlaying }} · {{ dict().lib2.keepPlaying }}</small>
              <a [routerLink]="['/', locale(), 'library', 'item', item.slug]">{{ item.title }}</a>
            </div>
            <div class="mp-frame" [class.video]="item.sourceType === 'youtube'">
              <iframe
                [src]="src"
                [title]="item.title"
                referrerpolicy="strict-origin-when-cross-origin"
                allow="autoplay; encrypted-media; picture-in-picture"
                loading="lazy"
              ></iframe>
            </div>
            <button type="button" class="mp-x" [attr.aria-label]="dict().lib2.closePlayer" (click)="player.stop()">×</button>
          </div>
        </section>
      }
    }
  `,
})
export class MiniPlayerComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly player = inject(LibraryPlayerService);
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  /** Ask the provider to start at once: the visitor pressed play to get here. */
  readonly safeSrc = computed(() => {
    const url = this.player.embedUrl();
    if (!url) return null;
    // Each provider spells it differently; Spotify's embed has no such flag.
    const flag = { youtube: 'autoplay=1', soundcloud: 'auto_play=true' }[this.player.item()?.sourceType as string];
    const src = flag ? url + (url.includes('?') ? '&' : '?') + flag : url;
    return this.sanitizer.bypassSecurityTrustResourceUrl(src);
  });
}
