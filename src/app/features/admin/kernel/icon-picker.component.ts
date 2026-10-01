import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { normalizeForSearch } from '../../../core/text-search';
import { CHANNEL_ICON_KEYS, CHANNEL_ICON_LABELS, type ChannelIconKey } from '../../../shared/ui/icon/icon.data';
import { ChannelIconComponent } from '../../../shared/ui/channel-icon/channel-icon.component';

/** A social link's host → its network's icon (doc 50 §5.2 smart suggestion). */
const HOST_ICONS: ReadonlyArray<readonly [readonly string[], ChannelIconKey]> = [
  [['facebook.com', 'fb.com', 'fb.me'], 'facebook'],
  [['instagram.com', 'instagr.am'], 'instagram'],
  [['x.com', 'twitter.com'], 'x'],
  [['threads.net', 'threads.com'], 'threads'],
  [['tiktok.com'], 'tiktok'],
  [['snapchat.com'], 'snapchat'],
  [['linkedin.com', 'lnkd.in'], 'linkedin'],
  [['pinterest.com', 'pin.it'], 'pinterest'],
  [['reddit.com'], 'reddit'],
  [['discord.gg', 'discord.com'], 'discord'],
  [['tumblr.com'], 'tumblr'],
  [['youtube.com', 'youtu.be'], 'youtube'],
  [['vimeo.com'], 'vimeo'],
  [['soundcloud.com'], 'soundcloud'],
  [['spotify.com'], 'spotify'],
  [['podcasts.apple.com'], 'apple-podcasts'],
  [['anghami.com'], 'anghami'],
  [['t.me', 'telegram.me', 'telegram.org'], 'telegram'],
  [['wa.me', 'whatsapp.com'], 'whatsapp'],
  [['signal.me', 'signal.group'], 'signal'],
  [['m.me', 'messenger.com'], 'messenger'],
  [['maps.google.com', 'goo.gl', 'maps.app.goo.gl'], 'map'],
];

/** The icon a URL's host implies, or null (an unknown host or not a URL). */
export function suggestIconFromUrl(url: string | null | undefined): ChannelIconKey | null {
  if (!url) return null;
  let host: string;
  try {
    host = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  for (const [domains, icon] of HOST_ICONS) {
    if (domains.some((d) => host === d || host.endsWith(`.${d}`))) return icon;
  }
  return null;
}

/**
 * Doc 50 §5.2: pick a channel icon. A radiogroup of icon buttons (each named
 * by its network, in the admin's language) plus "no icon" (= the type's
 * default), a search box, arrow-key navigation (roving tabindex) and a ring
 * on the selected one.
 */
@Component({
  selector: 'app-icon-picker',
  imports: [ChannelIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip">
      <input type="search" class="ip-q" [placeholder]="dict().admin.iconSearch" [attr.aria-label]="dict().admin.iconSearch" [value]="query()" (input)="query.set($any($event.target).value)" />
      <div class="ip-grid" role="radiogroup" [attr.aria-label]="label()" (keydown)="onKeydown($event)">
        <button type="button" role="radio" class="ip-opt ip-none" [attr.aria-checked]="value() === null" [attr.tabindex]="tabStop() === null ? 0 : -1" [attr.aria-label]="dict().admin.iconNone" (click)="pick(null)">
          <span aria-hidden="true">—</span>
        </button>
        @for (k of shown(); track k) {
          <button type="button" role="radio" class="ip-opt" [attr.aria-checked]="value() === k" [attr.tabindex]="tabStop() === k ? 0 : -1" [attr.aria-label]="name(k)" [attr.title]="name(k)" [attr.data-key]="k" (click)="pick(k)">
            <app-channel-icon [name]="k" />
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .ip {
      display: grid;
      gap: 10px;
    }
    .ip-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
      gap: 6px;
    }
    .ip-opt {
      display: grid;
      place-items: center;
      height: 44px;
      border: 1px solid var(--line);
      border-radius: var(--r);
      background: var(--surface);
      color: var(--text);
      cursor: pointer;
    }
    .ip-opt app-channel-icon {
      width: 20px;
      height: 20px;
    }
    .ip-opt:hover {
      border-color: var(--accent);
      color: var(--accent);
    }
    .ip-opt:focus-visible {
      outline: 3px solid var(--accent);
      outline-offset: 2px;
    }
    .ip-opt[aria-checked='true'] {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px var(--accent);
      color: var(--accent);
      background: var(--surface-2);
    }
  `,
})
export class IconPickerComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly dict = this.localeSvc.dict;

  /** The selected key, or null for "no icon" (the type's default). */
  readonly value = input<ChannelIconKey | null>(null);
  readonly label = input('');
  readonly valueChange = output<ChannelIconKey | null>();

  readonly query = signal('');
  readonly shown = computed(() => {
    const q = normalizeForSearch(this.query());
    if (!q) return CHANNEL_ICON_KEYS;
    return CHANNEL_ICON_KEYS.filter((k) => [k, CHANNEL_ICON_LABELS[k].ar, CHANNEL_ICON_LABELS[k].en].some((s) => normalizeForSearch(s).includes(q)));
  });
  /** The one radio in the tab order: the selected one when visible, else "no icon". */
  readonly tabStop = computed(() => {
    const v = this.value();
    return v && this.shown().includes(v) ? v : null;
  });

  name(k: ChannelIconKey): string {
    return CHANNEL_ICON_LABELS[k][this.localeSvc.locale()];
  }

  pick(k: ChannelIconKey | null): void {
    this.valueChange.emit(k);
  }

  /** Arrow keys move and select (radiogroup pattern); Home/End jump to the ends. */
  onKeydown(event: KeyboardEvent): void {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const radios = Array.from(this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role=radio]'));
    const current = radios.indexOf(document.activeElement as HTMLButtonElement);
    const rtl = getComputedStyle(this.host.nativeElement).direction === 'rtl';
    const step = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
    let next = (Math.max(current, 0) + step + radios.length) % radios.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = radios.length - 1;
    radios[next].focus();
    radios[next].click();
  }
}
