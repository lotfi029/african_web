import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { ImgComponent } from '../../shared/ui/img/img.component';
import type { Partner } from '../../core/api-types.public';

/**
 * Doc 52 §3.2: one partner — logo on a light plate (so a dark logo still
 * reads in dark mode), name, a three-line brief and «صفحة الشريك». The whole card links to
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
.pcard{display:flex;flex-direction:column;align-items:flex-start;gap:10px;height:100%;padding:18px 18px 20px;text-decoration:none;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:var(--r2);box-shadow:var(--sh-1);transition:border-color .25s var(--ease),transform .25s var(--ease),box-shadow .25s var(--ease)}
.pcard:hover{border-color:var(--accent-line);transform:translateY(-3px);box-shadow:var(--sh-2)}
.pcard:focus-visible{outline:none;box-shadow:var(--sh-2),var(--ring)}
.pcard-logo{align-self:stretch;height:104px;padding:14px;background:var(--logo-plate);border-radius:var(--r);display:grid;place-items:center;overflow:hidden}
.pcard-logo app-img,.pcard-logo img,.pcard-logo svg{display:block;width:100%;height:100%;object-fit:contain}
.pcard-name{font-weight:600;font-size:1.05rem;color:var(--heading);margin-top:4px}
.pcard-brief{font-size:.92rem;line-height:1.7;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.pcard-go{margin-top:auto;padding-top:6px;color:var(--accent);font-weight:600;font-size:.92rem}
  `,
  template: `
    @let p = partner();
    <a class="pcard" [routerLink]="['/', locale(), 'partners', p.slug]">
      <span class="pcard-logo"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.logoAsset?.alt ?? p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="240px" kind="logo" /></span>
      <b class="pcard-name">{{ p.name }}</b>
      @if (p.brief) {
        <span class="pcard-brief">{{ p.brief }}</span>
      }
      <span class="pcard-go">{{ dict().partners.page }} <span aria-hidden="true">{{ arrow() }}</span></span>
    </a>
  `,
})
export class PartnerCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly partner = input.required<Partner>();
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  /** "Forward" in reading order. */
  readonly arrow = computed(() => (this.locale() === 'ar' ? '←' : '→'));
}
