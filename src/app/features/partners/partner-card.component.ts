import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { ImgComponent } from '../../shared/ui/img/img.component';
import type { Partner } from '../../core/api-types.public';

/**
 * Library & partners redesign — one partner, as on ta3lom.sa/ar/partners:
 * centred on a soft card, the logo on a light chip (so a dark logo still
 * reads in dark mode; a partner without one shows its initial), the name,
 * the year, a short brief, then two clearly named links — the profile here
 * and the partner's own site. The card itself is not a link: it already
 * carries an external anchor, and a link inside a link is invalid and
 * unreachable by keyboard. Shared by /partners and /home (cards style).
 */
@Component({
  selector: 'app-partner-card',
  imports: [RouterLink, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like components.css: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  styles: `
app-partner-card{display:block}
.pcard{height:100%;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:26px 20px 14px;background:var(--surface-2);border:1px solid var(--line-2);border-radius:20px;transition:border-color .25s var(--ease),box-shadow .25s var(--ease)}
.pcard:hover,.pcard:focus-within{border-color:var(--accent-line);box-shadow:var(--sh-2)}
.pcard-logo{width:160px;height:90px;padding:10px 14px;border-radius:12px;background:var(--logo-plate-strong);display:grid;place-items:center;overflow:hidden;box-shadow:inset 0 0 0 1px var(--line-2)}
.pcard-logo app-img,.pcard-logo img,.pcard-logo svg{display:block;width:100%;height:100%;object-fit:contain}
.pcard-mono{width:100%;height:100%;display:grid;place-items:center;background:var(--teal);color:#fff;font-size:2rem;font-weight:600;border-radius:8px}
.pcard-name{margin-top:6px;font-weight:600;font-size:1.05rem;color:var(--heading)}
.pcard-year{font-size:.82rem;color:var(--muted)}
.pcard-brief{margin:0;font-size:.92rem;line-height:1.85;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.pcard-links{margin-top:auto;display:flex;flex-wrap:wrap;justify-content:center;column-gap:18px}
.pcard-links a{display:inline-flex;align-items:center;min-height:44px;font-size:.9rem;font-weight:600;color:var(--accent)}
  `,
  template: `
    @let p = partner();
    <div class="pcard">
      <span class="pcard-logo">
        @if (p.logoAsset; as logo) {
          <app-img [publicId]="logo.publicId" [alt]="logo.alt ?? p.name" [width]="logo.widthPx ?? null" [height]="logo.heightPx ?? null" sizes="160px" kind="logo" />
        } @else {
          <span class="pcard-mono" aria-hidden="true">{{ initial() }}</span>
        }
      </span>
      <b class="pcard-name">{{ p.name }}</b>
      @if (p.year) {
        <span class="pcard-year" dir="ltr">{{ p.year }}</span>
      }
      @if (p.brief) {
        <p class="pcard-brief">{{ p.brief }}</p>
      }
      <div class="pcard-links">
        <!-- The accessible names carry the partner: a page of cards all
             saying "View profile" tells a screen reader nothing. -->
        <a [routerLink]="['/', locale(), 'partners', p.slug]" [attr.aria-label]="dict().partners.profileOf.replace('{name}', p.name)">{{ dict().partners.profile }}</a>
        @if (p.url) {
          <a [href]="p.url" target="_blank" rel="noopener noreferrer" [attr.aria-label]="dict().partners.siteOf.replace('{name}', p.name) + ' ' + dict().partners.opensNew">{{ dict().partners.site }}</a>
        }
      </div>
    </div>
  `,
})
export class PartnerCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly partner = input.required<Partner>();
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  /** A partner with no logo shows its first letter instead of an empty chip. */
  readonly initial = computed(() => Array.from(this.partner().name.trim())[0] ?? '');
}
