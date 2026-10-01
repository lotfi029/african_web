import { ChangeDetectionStrategy, Component, RESPONSE_INIT, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { formatDate } from '../../core/format';
import { thumbFor } from '../../core/thumb';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import type { NewsDetail } from '../../core/api-types.public';
import type { NewsPostResult } from './news-post.resolver';

/**
 * Doc 50 §2.5 — `/:lang/news/:slug`, one page per post: breadcrumb, title
 * and date, the cover (above the fold, so eager and high priority), the
 * excerpt as a lead, the API's sanitised HTML body, then the older/newer
 * neighbours. A 404 from the API renders <app-not-found> (real 404
 * status); any other failure keeps a 200 with an error message.
 * `?preview=` is forwarded by the resolver and makes the page noindex.
 */
@Component({
  selector: 'app-news-detail',
  imports: [RouterLink, EmptyStateComponent, ImgComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (post(); as p) {
      <div class="ph">
        <div class="wrap">
          <nav class="crumbs">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
            <a [routerLink]="['/', locale(), 'news']">{{ dict().news.title }}</a><span>/</span>
            <span>{{ p.title }}</span>
          </nav>
          <h1>{{ p.title }}</h1>
          <p class="news-meta"><time [attr.datetime]="p.publishedOn">{{ date() }}</time></p>
        </div>
      </div>
      <article class="wrap wrap-pad news-post">
        @if (isPreview()) {
          <p class="preview-note" role="note">{{ dict().news.previewNote }}</p>
        }
        <figure class="cover">
          <app-img [publicId]="cover()?.publicId" [alt]="cover()?.alt ?? ''" [width]="cover()?.widthPx ?? null" [height]="cover()?.heightPx ?? null" sizes="(min-width: 860px) 820px, 100vw" kind="news" [priority]="true" />
        </figure>
        @if (p.excerpt) {
          <p class="lead">{{ p.excerpt }}</p>
        }
        @if (p.body) {
          <div class="prose" [innerHTML]="p.body"></div>
        }
        @if (p.prev || p.next) {
          <nav class="bn-nav" [attr.aria-label]="dict().news.title">
            @if (p.prev; as prev) {
              <a class="bn-nav-prev" [routerLink]="['/', locale(), 'news', prev.slug]">
                <span class="bn-nav-l">‹ {{ dict().news.prev }}</span><span class="bn-nav-t">{{ prev.title }}</span>
              </a>
            }
            @if (p.next; as next) {
              <a class="bn-nav-next" [routerLink]="['/', locale(), 'news', next.slug]">
                <span class="bn-nav-l">{{ dict().news.next }} ›</span><span class="bn-nav-t">{{ next.title }}</span>
              </a>
            }
          </nav>
        }
        <p class="bn-back"><a [routerLink]="['/', locale(), 'news']"><span class="arr" aria-hidden="true">←</span> {{ dict().news.all }}</a></p>
      </article>
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().news.error" />
      </div>
    }
  `,
})
export class NewsDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly result = toSignal(this.route.data.pipe(map((d) => d['result'] as NewsPostResult)));
  readonly isPreview = toSignal(this.route.queryParamMap.pipe(map((q) => !!q.get('preview'))), { initialValue: false });

  readonly post = computed<NewsDetail | null>(() => {
    const r = this.result();
    return r && 'post' in r ? r.post : null;
  });
  readonly notFound = computed(() => {
    const r = this.result();
    return !!r && 'notFound' in r;
  });
  readonly failed = computed(() => {
    const r = this.result();
    return !!r && 'error' in r;
  });
  readonly cover = computed(() => {
    const p = this.post();
    return p ? thumbFor(p) : null;
  });
  readonly date = computed(() => formatDate(this.post()?.publishedOn, this.locale()));

  constructor() {
    effect(() => {
      const p = this.post();
      const failed = this.failed();
      const preview = this.isPreview();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!p) return;
        const path = `/news/${p.slug}`;
        const image = this.cover() ? `${environment.siteOrigin}/files/${this.cover()!.publicId}/full` : undefined;
        this.seo.set({
          title: `${p.title} — ${dict.short}`,
          description: p.excerpt ?? '',
          path,
          locale,
          image,
          ogType: 'article',
          publishedTime: p.publishedOn,
          robots: preview ? 'noindex' : undefined,
          jsonLd: newsArticleLd(p, `${environment.siteOrigin}/${locale}${path}`, image, dict.name, locale),
        });
      });
    });
  }
}

/** Doc 50 §2.5: the post as schema.org NewsArticle. */
export function newsArticleLd(p: NewsDetail, url: string, image: string | undefined, siteName: string, locale: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: p.title,
    datePublished: p.publishedOn,
    ...(image ? { image: [image] } : {}),
    ...(p.excerpt ? { description: p.excerpt } : {}),
    inLanguage: locale,
    mainEntityOfPage: url,
    publisher: { '@type': 'Organization', name: siteName },
  };
}
