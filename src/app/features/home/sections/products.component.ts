import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { ProductGridComponent } from '../../../shared/ui/product-grid/product-grid.component';
import type { Product } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-products',
  imports: [ProductGridComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="paper rule-top" id="products">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2 class="h2">{{ dict().home.prodT }}</h2>
            <p class="lede">{{ dict().home.prodL }}</p>
          </div>
        </div>
        <app-product-grid [products]="products()" [donationsEnabled]="donationsEnabled()" />
      </div>
    </section>
  `,
})
export class ProductsComponent {
  private readonly localeSvc = inject(LocaleService);

  readonly products = input.required<Product[]>();
  readonly dict = this.localeSvc.dict;
  /** FR-D-05: live from /home's features.donations (see ProductGridComponent). */
  readonly donationsEnabled = input.required<boolean>();
}
