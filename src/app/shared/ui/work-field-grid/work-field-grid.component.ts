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
      @for (c of cards(); track c.item.id; let i = $index) {
        <li [class.is-main]="i === 0" [class.flip]="i > 0 && i % 2 === 0">
          @if (c.link; as link) {
            <a
              class="wf-card is-link"
              [href]="link.href"
              [attr.target]="link.external ? '_blank' : null"
              [attr.rel]="link.external ? 'noopener' : null"
              (click)="open($event, link)"
            >
              <ng-container *ngTemplateOutlet="body; context: { $implicit: c.item, link, n: i }" />
            </a>
          } @else {
            <div class="wf-card">
              <ng-container *ngTemplateOutlet="body; context: { $implicit: c.item, link: null, n: i }" />
            </div>
          }
        </li>
      }
    </ul>

    <ng-template #body let-p let-link="link" let-n="n">
      <!-- Option A (Nov 2026): the whole picture is always shown (contain),
           whatever its shape; the space around it is a blurred, faded copy of
           the same picture (the small thumb variant), so a tall or square
           image never leaves empty bars. -->
      <div class="wf-pic" [class.has-img]="!!p.imageAsset?.publicId">
        @if (p.imageAsset?.publicId; as id) {
          <app-img class="wf-bg" [publicId]="id" alt="" sizes="200px" aria-hidden="true" />
        }
        <app-img class="wf-main" [publicId]="p.imageAsset?.publicId" [alt]="p.imageAsset?.alt ?? ''" [width]="p.imageAsset?.widthPx ?? null" [height]="p.imageAsset?.heightPx ?? null" sizes="(min-width: 1000px) 560px, 100vw" />
      </div>
      <div class="wf-bd">
        <span class="wf-n" aria-hidden="true">{{ num(n) }}</span>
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
    /* Editorial rows: the first work field (featured, API 023, or first by
       order) is the main row — larger; the rest alternate image sides. */
    .wf-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .wf-grid > li { display: flex; }
    .wf-card {
      flex: 1;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      border: 1px solid var(--line);
      border-radius: var(--r2);
      overflow: hidden;
      background: var(--surface);
      box-shadow: var(--sh-1);
      color: inherit;
      text-decoration: none;
      transition: transform 0.35s var(--ease), box-shadow 0.35s var(--ease), border-color 0.35s var(--ease);
    }
    @media (min-width: 760px) {
      .wf-card { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); align-items: stretch; }
      li.flip .wf-pic { order: 2; }
      li.is-main .wf-card { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
    }
    .wf-card.is-link:hover,
    .wf-card.is-link:focus-visible {
      transform: translateY(-4px);
      box-shadow: var(--sh-2);
      border-color: var(--accent);
    }
    .wf-card.is-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    /* The frame: 4:3 when stacked (phones); beside the text it fills the
       row's height, with a floor so a short summary still gets a real picture.
       The <img>/<svg> inside <app-img> are sized in styles/components.css
       (.wf-pic …): emulated encapsulation keeps this file's rules off them. */
    .wf-pic {
      position: relative;
      aspect-ratio: 4 / 3;
      background: var(--tint);
      overflow: hidden;
      isolation: isolate;
    }
    @media (min-width: 760px) {
      .wf-pic { aspect-ratio: auto; min-height: 300px; height: 100%; }
      li.is-main .wf-pic { min-height: 360px; }
    }
    .wf-pic > app-img { position: absolute; inset: 0; display: block; }
    /* The blurred backdrop: scaled past the frame so the blur has no pale edge. */
    .wf-pic > app-img.wf-bg { z-index: -1; filter: blur(22px) saturate(1.15); opacity: 0.55; transform: scale(1.2); }
    /* The picture itself sits a little inside the frame. */
    .wf-pic.has-img > app-img.wf-main { inset: 14px; }
    .wf-bd {
      flex: 1;
      padding: 22px 26px 24px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 8px;
    }
    .wf-n { font-family: var(--fe); font-weight: 700; font-size: 1.9rem; line-height: 1; color: var(--sand); }
    .wf-bd h3 { font-size: 1.25rem; margin: 0; color: var(--heading); }
    li.is-main .wf-bd { padding: 32px 36px; gap: 12px; }
    li.is-main .wf-n { font-size: 2.6rem; }
    li.is-main .wf-bd h3 { font-size: clamp(1.4rem, 2.4vw, 1.9rem); }
    li.is-main .wf-bd p { font-size: 1.05rem; }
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
      .wf-card, .wf-arrow { transition: none; }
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

  /** 01, 02, … — the row's place in the list. */
  num(i: number): string {
    return String(i + 1).padStart(2, '0');
  }

  /** An in-site path navigates without a reload; everything else is left to the browser. */
  open(event: MouseEvent, link: SmartLink): void {
    if (link.external || link.href.startsWith('/files/') || !isPlainClick(event)) return;
    event.preventDefault();
    void this.router.navigateByUrl(link.href);
  }
}
