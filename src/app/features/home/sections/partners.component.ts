import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import type { Partner } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-partners',
  imports: [RevealOnScrollDirective, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="partners">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <span class="eyebrow">{{ dict().home.partT }}</span>
            <h2 class="h2">{{ dict().home.partT }}</h2>
          </div>
        </div>
        <div class="parts rv stagger" appRevealOnScroll>
          @for (p of partners(); track p.id) {
            @if (p.url) {
              <a [href]="p.url" target="_blank" rel="noopener noreferrer">
                <span class="lg"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.logoAsset?.alt ?? p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="56px" kind="logo" /></span>
                <b>{{ p.name }}</b>
                @if (p.brief) {
                  <span class="text-muted-xs">{{ p.brief }}</span>
                }
              </a>
            } @else {
              <div>
                <span class="lg"><app-img [publicId]="p.logoAsset?.publicId" [alt]="p.logoAsset?.alt ?? p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="56px" kind="logo" /></span>
                <b>{{ p.name }}</b>
                @if (p.brief) {
                  <span class="text-muted-xs">{{ p.brief }}</span>
                }
              </div>
            }
          }
        </div>
      </div>
    </section>
  `,
})
export class PartnersComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly partners = input.required<Partner[]>();
  readonly dict = this.localeSvc.dict;
}
