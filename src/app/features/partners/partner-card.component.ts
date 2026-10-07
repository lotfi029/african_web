import { ChangeDetectionStrategy, Component, ViewEncapsulation, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { ImgComponent } from '../../shared/ui/img/img.component';
import type { Partner } from '../../core/api-types.public';

/**
 * Doc 52 §3.2: one partner — logo on a light plate (so a dark logo still
 * reads in dark mode), name and a three-line brief. The whole card links to
 * the partner's own page here, not to its external site (that link is on
 * the detail page). Shared by /home (cards style) and /partners.
 */
@Component({
  selector: 'app-partner-card',
  imports: [RouterLink, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like components.css: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  // Logo on the light --logo-plate so a dark logo still reads in dark mode.
  styles: `
app-partner-card{display:block}
.pcard{display:flex;flex-direction:column;align-items:center;gap:10px;height:100%;padding:24px 20px;text-align:center;text-decoration:none;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:var(--r2);box-shadow:var(--sh-1);transition:border-color .25s var(--ease),transform .25s var(--ease)}
.pcard:hover{border-color:var(--accent-line);transform:translateY(-3px)}
.pcard-logo{width:88px;height:88px;padding:8px;background:var(--logo-plate);border-radius:var(--r);display:grid;place-items:center;overflow:hidden}
.pcard-logo app-img,.pcard-logo img,.pcard-logo svg{display:block;width:100%;height:100%;object-fit:contain}
.pcard-name{font-weight:600;font-size:1rem;color:var(--heading)}
.pcard-brief{font-size:.88rem;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
  `,
  template: `
    @let p = partner();
    <a class="pcard" [routerLink]="['/', locale(), 'partners', p.slug]">
      <span class="pcard-logo"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.logoAsset?.alt ?? p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="96px" kind="logo" /></span>
      <b class="pcard-name">{{ p.name }}</b>
      @if (p.brief) {
        <span class="pcard-brief">{{ p.brief }}</span>
      }
    </a>
  `,
})
export class PartnerCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly partner = input.required<Partner>();
  readonly locale = this.localeSvc.locale;
}
