import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { OrgChartComponent } from '../../shared/ui/org-chart/org-chart.component';
import type { OrgStructureResult } from './org-structure.resolver';

/**
 * 018 — `/:lang/about/org-structure` («من نحن» → «الهيكل التنظيمي»), like
 * ta3lom's: the published positions as a chart, each with the names of the
 * general-assembly / board members who hold it.
 */
@Component({
  selector: 'app-org-structure',
  imports: [RouterLink, EmptyStateComponent, OrgChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
          <a [routerLink]="['/', locale()]" fragment="about">{{ dict().nav.about }}</a><span>/</span>
          <span>{{ dict().orgPage.title }}</span>
        </nav>
        <h1>{{ dict().orgPage.title }}</h1>
        <p>{{ dict().orgPage.lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      @if (nodes(); as list) {
        @if (list.length) {
          <app-org-chart [nodes]="list" />
        } @else {
          <app-empty-state [title]="dict().orgPage.empty" />
        }
      } @else {
        <app-empty-state [title]="dict().govPage.hubError" />
      }
    </div>
  `,
})
export class OrgStructureComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
  private readonly result = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['result'] as OrgStructureResult)));
  /** The forest, or null when the API call failed. */
  readonly nodes = computed(() => {
    const r = this.result();
    return r && 'nodes' in r ? r.nodes : null;
  });

  constructor() {
    effect(() => {
      const dict = this.dict();
      const locale = this.locale();
      untracked(() =>
        this.seo.set({ title: `${dict.orgPage.title} — ${dict.short}`, description: dict.orgPage.lede, path: '/about/org-structure', locale }),
      );
    });
  }
}
