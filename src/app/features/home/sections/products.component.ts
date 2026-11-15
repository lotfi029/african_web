import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { WorkFieldGridComponent } from '../../../shared/ui/work-field-grid/work-field-grid.component';
import type { Product } from '../../../core/api-types.public';

/** «مجالات عملنا» (formerly «منتجاتنا»): the work-field cards, each leading to its own page. */
@Component({
  selector: 'app-home-products',
  imports: [WorkFieldGridComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top" aria-labelledby="wf-t">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 id="wf-t" class="h2">{{ dict().home.prodT }}</h2>
            <p class="lede">{{ dict().home.prodL }}</p>
          </div>
        </div>
        <app-work-field-grid [products]="products()" />
      </div>
    </section>
  `,
})
export class ProductsComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly products = input.required<Product[]>();
  readonly dict = this.localeSvc.dict;
}
