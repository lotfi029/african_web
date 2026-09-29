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

  // The mark is genuinely two-tone (8 sand + 8 teal shapes), and in dark
  // mode (docs/42 §4.5) the teal half has to turn light while the sand half
  // stays sand — two colours no single inherited `fill` can carry. So both
  // mark variants live same-document in <app-logo-sprite> (~2KB each),
  // where the page's own stylesheet reaches the <use> clones by class:
  // `.lgi{fill:var(--logo-ink)}` / `.lgs{fill:var(--logo-sand)}` for this
  // colour mark, `.lgm{fill:currentColor}` for the mono one
  // (components.css). Cross-document `<use>` can't take that route: the
  // external sprite would need its own <style> or style attributes, and
  // the CSP blocks both.
  readonly markRef = computed(() => (this.variant() === 'mono' ? '#lg-mark-mono' : '#lg-mark'));
  // The text, unlike the mark, is uniformly one colour in *each* variant
  // (79 shapes), so it stays in the external sprite and shares one geometry:
  // `#lg-text` carries no fill of its own and inherits it from the host
  // <svg class="name"> (`.brand .name{fill:var(--logo-ink)}`,
  // components.css) — an inherited property crosses into the <use> clone
  // with no stylesheet needed inside the sprite, which is what lets the
  // header logo follow the theme. `#lg-text-mono` is the same geometry
  // wrapped in a baked-in `fill:#fff` for the footer.
  readonly textRef = computed(() => (this.variant() === 'mono' ? '/logo-sprite.svg#lg-text-mono' : '/logo-sprite.svg#lg-text'));
}
