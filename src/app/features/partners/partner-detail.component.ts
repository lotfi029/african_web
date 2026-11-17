import { ChangeDetectionStrategy, Component, ViewEncapsulation, RESPONSE_INIT, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import type { PartnerDetail } from '../../core/api-types.public';
import type { PartnerResult } from './partner.resolver';

/**
 * Library & partners redesign — `/:lang/partners/:slug`, the partner's
 * profile as on ta3lom.sa: a page header (breadcrumb, the name as the page's
 * one <h1>, the brief as its lede), then the description (the API's
 * sanitised HTML, through .prose) beside an aside with the logo on a light
 * chip, the partner's group, the year and the website. A 404 renders
 * <app-not-found> (real 404); any other failure keeps a 200 with an error
 * message. `?preview=` makes it noindex.
 */
@Component({
  selector: 'app-partner-detail',
  imports: [RouterLink, EmptyStateComponent, ImgComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: `
.pf-head{background:var(--surface-2);padding-block:52px 44px}
.pf-head h1{margin:0;font-size:clamp(2rem,4.6vw,3.1rem);line-height:1.3}
.pf-head p{margin:12px 0 0;color:var(--muted);font-size:1.05rem;line-height:1.85;max-width:70ch}
.pf-body{padding-block:56px 72px}
.pf-split{display:grid;grid-template-columns:minmax(0,1fr);gap:40px;align-items:start}
@media(min-width:960px){.pf-split{grid-template-columns:minmax(0,1fr) 320px}.pf-aside{position:sticky;top:calc(var(--hdr-h) + 20px)}}
.pf-aside{background:var(--surface-2);border-radius:20px;padding:26px}
.pf-mark{width:120px;height:120px;border-radius:12px;background:var(--logo-plate-strong);display:grid;place-items:center;overflow:hidden;margin-bottom:16px;box-shadow:inset 0 0 0 1px var(--line-2)}
.pf-mark app-img,.pf-mark img{display:block;width:100%;height:100%;object-fit:contain;padding:10px}
.pf-mono{width:100%;height:100%;display:grid;place-items:center;background:var(--teal);color:#fff;font-size:2.5rem;font-weight:600}
.pf-aside h2{font-size:1.02rem;font-weight:500;margin:0 0 8px}
.pf-aside p{margin:0 0 10px;font-size:.92rem;color:var(--muted)}
.pf-site{display:inline-flex;align-items:center;min-height:44px;font-weight:600}
.pf-empty{color:var(--muted)}
  `,
  template: `
    @if (partner(); as p) {
      <div class="pf-head">
        <div class="wrap">
          <nav class="crumbs" [attr.aria-label]="dict().partners.title">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span aria-hidden="true">/</span>
            <a [routerLink]="['/', locale(), 'partners']">{{ dict().nav.partners }}</a><span aria-hidden="true">/</span>
            <span aria-current="page">{{ p.name }}</span>
          </nav>
          <h1>{{ p.name }}</h1>
          @if (p.brief) {
            <p>{{ p.brief }}</p>
          }
        </div>
      </div>
      <section class="pf-body">
        <div class="wrap">
          @if (isPreview()) {
            <p class="preview-note" role="note">{{ dict().partners.previewNote }}</p>
          }
          <div class="pf-split">
            <div>
              @if (p.body) {
                <div class="prose" [innerHTML]="p.body"></div>
              } @else {
                <p class="pf-empty">{{ dict().partners.noBody }}</p>
              }
            </div>
            <aside class="pf-aside">
              <span class="pf-mark">
                @if (p.logoAsset; as logo) {
                  <app-img [publicId]="logo.publicId" [alt]="logo.alt ?? p.name" [width]="logo.widthPx ?? null" [height]="logo.heightPx ?? null" sizes="120px" kind="logo" [priority]="true" />
                } @else {
                  <span class="pf-mono" aria-hidden="true">{{ initial() }}</span>
                }
              </span>
              <h2>{{ dict().partners.types[p.type ?? 'supporter'] }}</h2>
              @if (p.year) {
                <p>{{ dict().partners.year }}: <span dir="ltr">{{ p.year }}</span></p>
              }
              @if (p.url) {
                <a class="pf-site" [href]="p.url" target="_blank" rel="noopener noreferrer">{{ dict().partners.site }}<span class="sr"> {{ dict().partners.opensNew }}</span></a>
              }
            </aside>
          </div>
        </div>
      </section>
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().partners.detailError" />
      </div>
    }
  `,
})
export class PartnerDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly result = toSignal(this.route.data.pipe(map((d) => d['result'] as PartnerResult)));
  readonly isPreview = toSignal(this.route.queryParamMap.pipe(map((q) => !!q.get('preview'))), { initialValue: false });

  readonly partner = computed<PartnerDetail | null>(() => {
    const r = this.result();
    return r && 'partner' in r ? r.partner : null;
  });
  readonly notFound = computed(() => {
    const r = this.result();
    return !!r && 'notFound' in r;
  });
  readonly initial = computed(() => Array.from(this.partner()?.name.trim() ?? '')[0] ?? '');
  readonly failed = computed(() => {
    const r = this.result();
    return !!r && 'error' in r;
  });

  constructor() {
    effect(() => {
      const p = this.partner();
      const failed = this.failed();
      const preview = this.isPreview();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!p) return;
        this.seo.set({
          title: `${p.name} — ${dict.partners.title}`,
          description: p.brief ?? dict.partners.lede,
          path: `/partners/${p.slug}`,
          locale,
          image: p.logoAsset ? `${environment.siteOrigin}/files/${p.logoAsset.publicId}/full` : undefined,
          robots: preview ? 'noindex' : undefined,
        });
      });
    });
  }
}
