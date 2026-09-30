import { ChangeDetectionStrategy, Component, PLATFORM_ID, RESPONSE_INIT, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { formatBytes, formatDate } from '../../core/format';
import { targetFor } from '../../core/nav-data';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { DocThumbComponent } from '../../shared/ui/doc-thumb/doc-thumb.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import { ImageLightboxComponent } from './image-lightbox.component';
import { initialsOf } from './beneficiary-card.component';
import type { BeneficiaryPostResult } from './beneficiary-post.resolver';
import type { BeneficiaryAttachment, BeneficiaryPost, HomePayload } from '../../core/api-types.public';

/**
 * docs/42 §5.3 — `/:lang/beneficiaries/:slug`, one page per post.
 *
 * The resolver's three outcomes: the post; `notFound`, rendered by
 * <app-not-found> (which sets the real 404 through RESPONSE_INIT); or
 * `error`, an error message with the status left at 200 so a short API
 * outage never reads to a crawler as a missing page.
 */
@Component({
  selector: 'app-beneficiary-post',
  imports: [RouterLink, EmptyStateComponent, ImgComponent, IconComponent, NotFoundComponent, ImageLightboxComponent, DocThumbComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (post(); as p) {
      <div class="ph">
        <div class="wrap">
          <nav class="crumbs">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
            <a [routerLink]="['/', locale(), 'beneficiaries']">{{ dict().bn.title }}</a><span>/</span>
            <span>{{ p.title }}</span>
          </nav>
          <div class="bn-post-meta">
            @if (languageChip(); as chip) {
              @if (chip.link) {
                <a class="tagx teal" [routerLink]="chip.link" [queryParams]="{ itemLang: p.languageCode }">{{ chip.label }}</a>
              } @else {
                <span class="tagx">{{ chip.label }}</span>
              }
            }
            <span class="date">{{ date() }}</span>
            @if (p.rating; as r) {
              <span class="bn-stars" role="img" [attr.aria-label]="ratingLabel()"><span aria-hidden="true">{{ stars() }}</span></span>
            }
          </div>
          <h1>{{ p.title }}</h1>
          <div class="bn-who bn-who-lg">
            <span class="bn-av" aria-hidden="true">{{ initials() }}</span>
            <span class="bn-who-t">
              <b>{{ p.personName }}</b>
              <span>{{ byline() }}</span>
            </span>
          </div>
        </div>
      </div>

      <div class="wrap wrap-pad bn-post">
        @if (p.body) {
          <div class="bn-body prose" [innerHTML]="p.body"></div>
        }

        @if (images().length) {
          <section class="bn-sec" aria-labelledby="bn-images-h">
            <h2 id="bn-images-h" class="h3-compact">{{ dict().bn.images }} ({{ images().length }})</h2>
            <div class="bn-thumbs">
              @for (att of images(); track att.id; let i = $index) {
                <figure>
                  <button type="button" class="bn-thumb" (click)="openLightbox(i)">
                    <app-img [publicId]="att.asset.publicId" [alt]="att.asset.alt ?? att.caption ?? ''" [width]="att.asset.widthPx" [height]="att.asset.heightPx" sizes="(min-width: 760px) 240px, 50vw" />
                  </button>
                  @if (att.caption) {
                    <figcaption>{{ att.caption }}</figcaption>
                  }
                </figure>
              }
            </div>
          </section>
        }

        @if (pdfs().length) {
          <section class="bn-sec" aria-labelledby="bn-files-h">
            <h2 id="bn-files-h" class="h3-compact">{{ dict().bn.files }} ({{ pdfs().length }})</h2>
            <div class="docs">
              @for (att of pdfs(); track att.id) {
                <div class="doc bn-pdf">
                  <app-doc-thumb [asset]="att.asset" />
                  <span class="bn-pdf-t">
                    <span class="t">{{ att.caption || dict().bn.pdfDoc }}</span>
                    <span class="m">PDF · {{ size(att) }}</span>
                  </span>
                  <span class="bn-pdf-acts">
                    <a class="btn btn-ghost sm" [href]="fileUrl(att) + '?inline=1'" target="_blank" rel="noopener">
                      {{ dict().bn.viewPdf }} <app-icon class="ico" name="external" /><span class="sr">{{ dict().bn.newTab }}</span>
                    </a>
                    <a class="btn btn-quiet sm" [href]="fileUrl(att)" download>
                      <app-icon class="ico" name="download" /> {{ dict().bn.download }}
                    </a>
                  </span>
                </div>
              }
            </div>
          </section>
        }

        <div class="bn-share">
          <button type="button" class="btn btn-quiet sm" (click)="copyLink()"><app-icon class="ico" name="file" /> {{ dict().bn.copyLink }}</button>
          <a class="btn btn-quiet sm" [href]="whatsappHref()" target="_blank" rel="noopener">{{ dict().bn.whatsapp }}<span class="sr">{{ dict().bn.newTab }}</span></a>
          @if (canShare()) {
            <button type="button" class="btn btn-quiet sm" (click)="share()"><app-icon class="ico" name="share" /> {{ dict().bn.share }}</button>
          }
        </div>

        @if (p.prev || p.next) {
          <nav class="bn-nav" [attr.aria-label]="dict().bn.title">
            @if (p.prev; as prev) {
              <a class="bn-nav-prev" [routerLink]="['/', locale(), 'beneficiaries', prev.slug]">
                <span class="bn-nav-l">‹ {{ dict().bn.prev }}</span><span class="bn-nav-t">{{ prev.title }}</span>
              </a>
            }
            @if (p.next; as next) {
              <a class="bn-nav-next" [routerLink]="['/', locale(), 'beneficiaries', next.slug]">
                <span class="bn-nav-l">{{ dict().bn.next }} ›</span><span class="bn-nav-t">{{ next.title }}</span>
              </a>
            }
          </nav>
        }
        <p class="bn-back"><a [routerLink]="['/', locale(), 'beneficiaries']"><span class="arr" aria-hidden="true">←</span> {{ dict().bn.all }}</a></p>
      </div>

      <app-bn-lightbox [images]="images()" [open]="lightboxOpen()" [(index)]="lightboxIndex" (close)="lightboxOpen.set(false)" />
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().bn.error" />
      </div>
    }
  `,
})
export class BeneficiaryPostComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // Only for `error`: an explicit 200 in case anything earlier set another.
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly result = toSignal(this.route.data.pipe(map((d) => d['result'] as BeneficiaryPostResult)));
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly post = computed<BeneficiaryPost | null>(() => {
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

  readonly images = computed(() => (this.post()?.attachments ?? []).filter((a) => a.asset.kind === 'image'));
  readonly pdfs = computed(() => (this.post()?.attachments ?? []).filter((a) => a.asset.kind === 'pdf'));
  readonly initials = computed(() => initialsOf(this.post()?.personName ?? ''));
  readonly date = computed(() => formatDate(this.post()?.publishedOn, this.locale()));
  readonly byline = computed(() => {
    const p = this.post();
    return p ? [p.personRole, p.country, p.programme].filter(Boolean).join(' · ') : '';
  });
  readonly stars = computed(() => {
    const r = Math.max(0, Math.min(5, this.post()?.rating ?? 0));
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  });
  readonly ratingLabel = computed(() => this.dict().bn.ratingOf.replace('{n}', String(this.post()?.rating ?? 0)));

  /** The language chip (docs/42 §5.3): the language's name from the shell's
   * /home data, linking to its library with the Phase 2 rule when it has
   * items there. */
  readonly languageChip = computed(() => {
    const code = this.post()?.languageCode;
    if (!code) return null;
    const lang = this.home()?.languages.find((l) => l.code === code);
    const t = lang ? targetFor(lang) : null;
    return { label: lang?.nativeName ?? code, link: t ? ['/', this.locale(), 'library', t] : null };
  });

  readonly pageUrl = computed(() => `${environment.siteOrigin}/${this.locale()}/beneficiaries/${this.post()?.slug ?? ''}`);
  readonly whatsappHref = computed(() => `https://wa.me/?text=${encodeURIComponent(`${this.post()?.title ?? ''} ${this.pageUrl()}`)}`);
  // Set after render only, so server and client HTML agree at hydration.
  readonly canShare = signal(false);

  readonly lightboxOpen = signal(false);
  readonly lightboxIndex = signal(0);

  constructor() {
    afterNextRender(() => this.canShare.set(typeof navigator.share === 'function'));

    effect(() => {
      const p = this.post();
      const failed = this.failed();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!p) return;
        this.lightboxOpen.set(false);
        this.seo.set({
          title: `${p.title} — ${dict.short}`,
          description: p.excerpt ?? '',
          path: `/beneficiaries/${p.slug}`,
          locale,
          image: p.coverAsset ? `${environment.siteOrigin}/files/${p.coverAsset.publicId}/full` : undefined,
        });
      });
    });
  }

  fileUrl(att: BeneficiaryAttachment): string {
    return `/files/${att.asset.publicId}`;
  }

  size(att: BeneficiaryAttachment): string {
    return formatBytes(att.asset.sizeBytes);
  }

  openLightbox(i: number): void {
    this.lightboxIndex.set(i);
    this.lightboxOpen.set(true);
  }

  copyLink(): void {
    if (!this.isBrowser) return;
    void navigator.clipboard?.writeText(this.pageUrl()).then(
      () => this.toast.show(this.dict().bn.copied),
      () => {},
    );
  }

  share(): void {
    void navigator.share?.({ title: this.post()?.title, url: this.pageUrl() }).catch(() => {});
  }
}
