import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { inject } from '@angular/core';

// Ported from homeafrican-site/src/05-core.js's VB map + logoLockup()/logoFooter().
const VB = { pen: '1335 305 433 1389', name: '232 914 970 361' };

// 'vertical' removed (plan W2-2) — no caller ever used it (only 'horizontal'
// in the header and 'mono' in the footer), yet its `lg-vert` group was
// ~47,000 of the external sprite's 90,020 bytes, over half of a file every
// non-mono logo render had to fetch.
export type LogoVariant = 'horizontal' | 'mono';

@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="brand" [class]="cls()">
      <svg class="pen" [attr.viewBox]="vb.pen" aria-hidden="true"><use [attr.href]="markRef()" /></svg>
      <span class="rule"></span>
      <svg class="name" [attr.viewBox]="vb.name" role="img" [attr.aria-label]="label()"><use [attr.href]="textRef()" /></svg>
    </span>
  `,
})
export class LogoComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly variant = input<LogoVariant>('horizontal');
  readonly vb = VB;

  readonly cls = computed(() => (this.variant() === 'mono' ? 'mono-logo' : ''));
  readonly label = computed(() => this.localeSvc.dict().full);

  // The mark is genuinely two-tone (8 sand + 8 teal shapes, verified
  // per-shape) in its colour rendering, not a single fill — so unlike the
  // text below, there is no shared-geometry win available here without
  // authoring per-shape <use> overrides for a ~2KB asset, which isn't worth
  // the risk to a brand mark. It stays two small, independent, hand-kept
  // groups. `lg-mark-mono` stays same-document (rendered inline by
  // <app-logo-sprite>): it uses `fill:currentColor` to track the footer's
  // text colour, and cross-document `<use href="external.svg#id">` has
  // historically inconsistent `currentColor` inheritance across browsers.
  readonly markRef = computed(() => (this.variant() === 'mono' ? '#lg-mark-mono' : '/logo-sprite.svg#lg-mark'));
  // The text, unlike the mark, is uniformly one colour in *each* variant
  // (79 shapes, all `cls-2`/teal in colour, all `currentColor` in mono) —
  // genuinely the same geometry rendered twice for one fill difference. So
  // `public/logo-sprite.svg`'s `#lg-text-mono` is now a same-document
  // `<use href="#lg-text">` wrapped in `fill:#fff`, not a second copy of
  // the 79 shapes: this reference is cross-document like the colour
  // variant, safely, because a *baked-in* `#fff` fill (not `currentColor`)
  // carries none of the cross-document inheritance risk above.
  readonly textRef = computed(() => (this.variant() === 'mono' ? '/logo-sprite.svg#lg-text-mono' : '/logo-sprite.svg#lg-text'));
}
