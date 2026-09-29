import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { formatDate } from '../../core/format';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import type { BeneficiaryCard } from '../../core/api-types.public';

/** Up to two initials for the no-cover block and the avatar. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();
}

/**
 * docs/42 §5.2 — one post as a card. The whole card is a single <a>, so a
 * keyboard user gets one tab stop per card. Stars are decorative, with the
 * rating given as text for screen readers. Shared by the list page and the
 * home teaser.
 */
@Component({
  selector: 'app-bn-card',
  imports: [RouterLink, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="bn-card" [routerLink]="['/', locale(), 'beneficiaries', card().slug]">
      <span class="bn-pic">
        @if (card().coverAsset; as cover) {
          <app-img [publicId]="cover.publicId" [alt]="cover.alt ?? ''" [width]="cover.widthPx" [height]="cover.heightPx" sizes="(min-width: 1000px) 360px, (min-width: 760px) 50vw, 100vw" />
        } @else {
          <span class="bn-initials" aria-hidden="true">{{ initials() }}</span>
        }
        @if (card().attachmentCounts.image || card().attachmentCounts.pdf) {
          <span class="bn-badges">
            @if (card().attachmentCounts.image; as n) {
              <span class="bn-badge" [attr.aria-label]="n + ' ' + dict().bn.imagesN"><app-icon class="ico" name="image" /> {{ n }}</span>
            }
            @if (card().attachmentCounts.pdf; as n) {
              <span class="bn-badge" [attr.aria-label]="n + ' ' + dict().bn.pdfN"><app-icon class="ico" name="doc" /> {{ n }}</span>
            }
          </span>
        }
      </span>
      <span class="bn-bd">
        <span class="bn-who">
          <span class="bn-av" aria-hidden="true">{{ initials() }}</span>
          <span class="bn-who-t">
            <b>{{ card().personName }}@if (card().country; as c) { <span class="bn-country"> · {{ c }}</span> }</b>
            @if (card().personRole; as role) {
              <span>{{ role }}</span>
            }
          </span>
        </span>
        @if (card().rating || card().programme) {
          <span class="bn-meta">
            @if (card().rating; as r) {
              <span class="bn-stars" role="img" [attr.aria-label]="ratingLabel()"><span aria-hidden="true">{{ stars() }}</span></span>
            }
            @if (card().programme; as prog) {
              <span class="bn-prog">{{ prog }}</span>
            }
          </span>
        }
        <span class="bn-title">{{ card().title }}</span>
        @if (card().excerpt; as ex) {
          <span class="bn-ex">{{ ex }}</span>
        }
        <span class="bn-foot">
          <span class="date">{{ date() }}</span>
          <span class="bn-more">{{ dict().bn.readMore }} <span class="arr" aria-hidden="true">→</span></span>
        </span>
      </span>
    </a>
  `,
})
export class BeneficiaryCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly card = input.required<BeneficiaryCard>();

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly initials = computed(() => initialsOf(this.card().personName));
  readonly date = computed(() => formatDate(this.card().publishedOn, this.locale()));
  readonly stars = computed(() => {
    const r = Math.max(0, Math.min(5, this.card().rating ?? 0));
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  });
  readonly ratingLabel = computed(() => this.dict().bn.ratingOf.replace('{n}', String(this.card().rating ?? 0)));
}
