import { ChangeDetectionStrategy, Component, ViewEncapsulation, RESPONSE_INIT, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import type { PartnerDetail } from '../../core/api-types.public';
import type { PartnerResult } from './partner.resolver';

/**
 * Doc 52 §3.2 — `/:lang/partners/:slug`: breadcrumb, a large logo, the
 * name and brief, the description (the API's sanitised HTML), "Visit the
 * partner's website" when it has one, then the previous/next partner on the
 * partners page. A 404 renders <app-not-found> (real 404); any other
 * failure keeps a 200 with an error message. `?preview=` makes it noindex.
 */
@Component({
  selector: 'app-partner-detail',
  imports: [RouterLink, EmptyStateComponent, IconComponent, ImgComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like components.css: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  // The partner page's logo plate and header row.
  styles: `
.partners-intro{margin-bottom:28px}
.partner-head{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:center;margin-bottom:28px}
@media(min-width:640px){.partner-head{grid-template-columns:160px minmax(0,1fr)}}
.partner-logo{width:160px;height:160px;padding:16px;background:var(--logo-plate);border-radius:var(--r2);display:grid;place-items:center;overflow:hidden;border:1px solid var(--line)}
.partner-logo app-img,.partner-logo img,.partner-logo svg{display:block;width:100%;height:100%;object-fit:contain}
.partner-page .lead{font-size:1.1rem;line-height:1.9;color:var(--text);margin:0 0 16px}
.partner-visit{display:inline-flex;align-items:center;gap:8px}
.partner-visit app-icon{width:16px;height:16px}
.partner-page .prose{margin-bottom:28px}
  `,
  template: `
    @if (partner(); as p) {
      <div class="ph">
        <div class="wrap">
          <nav class="crumbs">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
            <a [routerLink]="['/', locale(), 'partners']">{{ dict().partners.title }}</a><span>/</span>
            <span>{{ p.name }}</span>
          </nav>
          <h1>{{ p.name }}</h1>
        </div>
      </div>
      <article class="wrap wrap-pad partner-page">
        @if (isPreview()) {
          <p class="preview-note" role="note">{{ dict().partners.previewNote }}</p>
        }
        <div class="partner-head">
          <span class="partner-logo">
            <app-img [publicId]="p.logoAsset?.publicId" [alt]="p.logoAsset?.alt ?? p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="160px" kind="logo" [priority]="true" />
          </span>
          <div>
            @if (p.brief) {
              <p class="lead">{{ p.brief }}</p>
            }
            @if (p.url) {
              <a class="btn btn-primary partner-visit" [href]="p.url" target="_blank" rel="noopener noreferrer">
                {{ dict().partners.visit }} <app-icon name="external" aria-hidden="true" /><span class="sr">{{ dict().partners.opensNew }}</span>
              </a>
            }
          </div>
        </div>
        @if (p.body) {
          <div class="prose" [innerHTML]="p.body"></div>
        }
        @if (p.prev || p.next) {
          <nav class="bn-nav" [attr.aria-label]="dict().partners.title">
            @if (p.prev; as prev) {
              <a class="bn-nav-prev" [routerLink]="['/', locale(), 'partners', prev.slug]">
                <span class="bn-nav-l">‹ {{ dict().partners.prev }}</span><span class="bn-nav-t">{{ prev.name }}</span>
              </a>
            }
            @if (p.next; as next) {
              <a class="bn-nav-next" [routerLink]="['/', locale(), 'partners', next.slug]">
                <span class="bn-nav-l">{{ dict().partners.next }} ›</span><span class="bn-nav-t">{{ next.name }}</span>
              </a>
            }
          </nav>
        }
        <p class="bn-back"><a [routerLink]="['/', locale(), 'partners']"><span class="arr" aria-hidden="true">←</span> {{ dict().partners.back }}</a></p>
      </article>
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
