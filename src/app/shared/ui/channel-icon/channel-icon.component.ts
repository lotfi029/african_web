import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { channelIconSvg } from '../icon/icon.data';

/**
 * Doc 50 §5: a contact channel's icon by its API `icon` key. Written into
 * the host like <app-icon> (see the SSR note there); decorative — the link
 * around it carries the name.
 */
@Component({
  selector: 'app-channel-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[innerHTML]': 'markup()', 'aria-hidden': 'true' },
  template: '',
})
export class ChannelIconComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<string>();
  // Trusted static markup from icon.data.ts only — never API text.
  readonly markup = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(channelIconSvg(this.name())));
}
