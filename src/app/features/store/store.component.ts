import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';

/**
 * Doc 50 §7.3: `/:lang/store` — a placeholder until the store launches.
 * No API calls; `noindex` so the empty page never reaches search results.
 */
@Component({
  selector: 'app-store',
  imports: [RouterLink, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().store.title }}</span>
        </nav>
        <h1>{{ dict().store.title }}</h1>
      </div>
    </div>
    <div class="wrap wrap-pad store-body">
      <app-empty-state [title]="dict().store.emptyT" [body]="dict().store.emptyP" />
      <a class="btn btn-primary" [routerLink]="['/', locale()]">{{ dict().store.backHome }}</a>
    </div>
  `,
  styles: `
    .store-body {
      display: grid;
      justify-items: center;
      gap: 24px;
    }
    .store-body app-empty-state {
      width: 100%;
    }
  `,
})
export class StoreComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;

  constructor() {
    const dict = this.dict();
    inject(SeoService).set({
      title: `${dict.store.title} — ${dict.short}`,
      description: dict.store.emptyT,
      path: '/store',
      locale: this.locale(),
      robots: 'noindex',
    });
  }
}
