import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../directives/reveal-on-scroll.directive';
import { ImgComponent } from '../img/img.component';
import { isPlainClick, smartLink, type SmartLink } from '../smart-link';
import type { Product } from '../../../core/api-types.public';

interface WorkFieldCard {
  item: Product;
  link: SmartLink | null;
}

/**
 * «مجالات عملنا» — the home page's work-field cards (formerly the donation
 * products grid). Each card leads to the editor-set `linkUrl`: an external
 * URL opens in a new tab, a site path navigates in-app. A card with no link
 * is a plain card. No price and no donate button.
 */
@Component({
  selector: 'app-work-field-grid',
  imports: [NgTemplateOutlet, RevealOnScrollDirective, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="wf-grid rv stagger" appRevealOnScroll role="list">
      @for (c of cards(); track c.item.id) {
        <li>
          @if (c.link; as link) {
            <a
              class="wf-card is-link"
              [href]="link.href"
              [attr.target]="link.external ? '_blank' : null"
              [attr.rel]="link.external ? 'noopener' : null"
              (click)="open($event, link)"
            >
              <ng-container *ngTemplateOutlet="body; context: { $implicit: c.item, link }" />
            </a>
          } @else {
            <div class="wf-card">
              <ng-container *ngTemplateOutlet="body; context: { $implicit: c.item, link: null }" />
            </div>
          }
        </li>
      }
    </ul>

    <ng-template #body let-p let-link="link">
      <div class="wf-pic">
        <app-img [publicId]="p.imageAsset?.publicId" [alt]="p.imageAsset?.alt ?? ''" [width]="p.imageAsset?.widthPx ?? null" [height]="p.imageAsset?.heightPx ?? null" sizes="(min-width: 980px) 33vw, (min-width: 640px) 50vw, 100vw" />
      </div>
      <div class="wf-bd">
        <h3>{{ p.title }}</h3>
        @if (p.summary) {
          <p>{{ p.summary }}</p>
        }
        @if (link) {
          <span class="wf-more">
            {{ dict().workFields.more }} <span class="wf-arrow" aria-hidden="true">{{ link.external ? '↗' : arrow() }}</span>
            @if (link.external) {
              <span class="sr">{{ dict().workFields.newTab }}</span>
            }
          </span>
        }
      </div>
    </ng-template>
  `,
  styles: `
    .wf-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 22px;
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 640px) {
      .wf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 1000px) {
      .wf-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    .wf-grid > li { display: flex; }
    .wf-card {
      flex: 1;
      display: flex;
      flex-direction: column;
      border: 1px solid var(--line);
      border-radius: var(--r2);
      overflow: hidden;
      background: var(--surface);
      box-shadow: var(--sh-1);
      color: inherit;
      text-decoration: none;
      transition: transform 0.35s var(--ease), box-shadow 0.35s var(--ease), border-color 0.35s var(--ease);
    }
    .wf-card.is-link:hover,
    .wf-card.is-link:focus-visible {
      transform: translateY(-4px);
      box-shadow: var(--sh-2);
      border-color: var(--accent);
    }
    .wf-card.is-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .wf-pic {
      aspect-ratio: 16 / 10;
      background: var(--tint);
      overflow: hidden;
    }
    .wf-pic :is(img, svg) {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 0.6s var(--ease);
    }
    .wf-card.is-link:hover .wf-pic img { transform: scale(1.04); }
    .wf-bd {
      flex: 1;
      padding: 20px 22px 22px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .wf-bd h3 { font-size: 1.15rem; margin: 0; color: var(--heading); }
    .wf-bd p { margin: 0; font-size: 0.97rem; color: var(--text-2); line-height: 1.75; }
    .wf-more {
      margin-top: auto;
      padding-top: 10px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--accent);
      font-weight: 600;
    }
    .wf-arrow { transition: transform 0.3s var(--ease); }
    .wf-card.is-link:hover .wf-arrow { transform: translateX(var(--wf-shift, 4px)); }
    :host-context([dir='rtl']) .wf-card { --wf-shift: -4px; }
    @media (prefers-reduced-motion: reduce) {
      .wf-card, .wf-pic img, .wf-arrow { transition: none; }
      .wf-card.is-link:hover { transform: none; }
    }
  `,
})
export class WorkFieldGridComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly router = inject(Router);

  readonly products = input.required<Product[]>();
  readonly dict = this.localeSvc.dict;
  /** "Forward" in reading order. */
  readonly arrow = computed(() => (this.localeSvc.locale() === 'ar' ? '←' : '→'));

  readonly cards = computed<WorkFieldCard[]>(() => {
    const locale = this.localeSvc.locale();
    return this.products().map((item) => ({ item, link: smartLink(item.linkUrl, locale) }));
  });

  /** An in-site path navigates without a reload; everything else is left to the browser. */
  open(event: MouseEvent, link: SmartLink): void {
    if (link.external || link.href.startsWith('/files/') || !isPlainClick(event)) return;
    event.preventDefault();
    void this.router.navigateByUrl(link.href);
  }
}
