import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { RevealOnScrollDirective } from '../../directives/reveal-on-scroll.directive';
import { ImgComponent } from '../img/img.component';
import { DialogComponent } from '../dialog/dialog.component';
import { ApiService } from '../../../core/api.service';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { Product } from '../../../core/api-types.public';

/**
 * The donation product cards and their donate dialog — the home page's
 * products section and the donate page (doc 46 F3) render the same thing.
 * While `donationsEnabled` is false there is no button and no dialog
 * (FR-D-05: hidden by configuration, not shipped as a mock).
 */
@Component({
  selector: 'app-product-grid',
  imports: [RevealOnScrollDirective, ImgComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid g2 rv stagger" appRevealOnScroll>
      @for (p of products(); track p.id) {
        <div class="prod">
          <div class="pic"><app-img [publicId]="p.imageAsset?.publicId" [alt]="p.imageAsset?.alt ?? p.title" [width]="p.imageAsset?.widthPx ?? null" [height]="p.imageAsset?.heightPx ?? null" /></div>
          <div class="bd">
            <h3>{{ p.title }}</h3>
            @if (p.summary) {
              <p>{{ p.summary }}</p>
            }
            <div class="row">
              <span class="price">{{ p.priceSar ? p.priceSar + ' ' + dict().prod.sar : dict().prod.flex }}</span>
              @if (donationsEnabled()) {
                <button class="btn btn-sand sm" type="button" (click)="donate(p)">{{ dict().donate }}</button>
              }
            </div>
          </div>
        </div>
      }
    </div>

    @if (donationsEnabled()) {
      <app-dialog [open]="dialogOpen()" [heading]="dict().donateM.title" (close)="dialogOpen.set(false)">
        @if (status() === 'unavailable') {
          <p>{{ dict().donateM.notAvailable }}</p>
        } @else if (status() === 'loading') {
          <p>…</p>
        }
      </app-dialog>
    }
  `,
})
export class ProductGridComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly products = input.required<Product[]>();
  readonly dict = this.localeSvc.dict;

  // FR-D-05 (plan C3): the button and its dialog only render at all when
  // this is true. Read live from /home's features.donations, replacing
  // the build-time constant that used to live in core/feature-flags.ts —
  // the association can now switch this without a redeploy, which is what
  // FR-D-05 asks for. home.component.ts only renders this component at
  // all inside its `@if (payload(); as p)` block, so there's no path
  // where this input is needed but /home has failed to load.
  readonly donationsEnabled = input.required<boolean>();

  readonly dialogOpen = signal(false);
  readonly status = signal<'idle' | 'loading' | 'unavailable'>('idle');

  donate(product: Product): void {
    this.dialogOpen.set(true);
    this.status.set('loading');
    this.api
      .post('/donations/intent', { productId: product.id })
      // One-shot, user-triggered — just don't let a component destroyed
      // mid-flight go on to write to its signals afterwards.
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Donations are hard-stubbed server-side (always 503 FEATURE_DISABLED
        // — plan correction 4): a successful response never happens today, but
        // handling it is harmless once the backend implements the feature.
        next: () => this.status.set('idle'),
        // Every failure reads as "not available" today because every failure
        // *is* a 503 right now — the previous status===503 check was a dead
        // ternary with identical branches either way.
        error: (_err: ApiError) => this.status.set('unavailable'),
      });
  }
}
