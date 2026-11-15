import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { ImgComponent } from '../img/img.component';
import { IconComponent } from '../icon/icon.component';
import { isPlainClick, smartLink, type SmartLink } from '../smart-link';
import type { LibraryDocument } from '../../../core/api-types.public';

/**
 * One entry on the library's «الكتب» (layout `book`: a cover-led card) or
 * «الملفات» (layout `file`: a row) page. A document is either an uploaded
 * PDF — read it in the browser or download it — or an editor's link, which
 * may lead anywhere: off-site opens in a new tab, a site path navigates
 * in-app.
 */
@Component({
  selector: 'app-library-doc',
  imports: [ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "'ldoc ldoc-' + layout()" },
  template: `
    <div class="ldoc-pic" aria-hidden="true">
      @if (doc().coverAsset; as cover) {
        <app-img [publicId]="cover.publicId" alt="" [width]="cover.widthPx" [height]="cover.heightPx" sizes="(min-width: 980px) 25vw, 50vw" />
      } @else if (doc().fileAsset?.previewReady) {
        <app-img [publicId]="doc().fileAsset!.publicId" alt="" kind="pdf" sizes="(min-width: 980px) 25vw, 50vw" />
      } @else {
        <span class="ldoc-ic"><app-icon [name]="pdf() ? 'doc' : 'external'" /></span>
      }
    </div>
    <div class="ldoc-bd">
      <span class="ldoc-tag">{{ pdf() ? lp().pdf : lp().link }}</span>
      <h3>{{ doc().title }}</h3>
      @if (doc().author) {
        <p class="ldoc-by">{{ lp().author }}: {{ doc().author }}</p>
      }
      @if (doc().description) {
        <p class="ldoc-desc">{{ doc().description }}</p>
      }
      <div class="ldoc-actions">
        @if (pdf(); as id) {
          <a class="btn btn-primary sm" [href]="'/files/' + id + '?inline=1'" target="_blank" rel="noopener">
            {{ layout() === 'book' ? lp().books.cta : lp().files.cta }}<span class="sr"> — {{ doc().title }} {{ lp().newTab }}</span>
          </a>
          <a class="btn btn-ghost sm" [href]="downloadHref(id)" download>
            <app-icon name="download" /> {{ lp().download }}<span class="sr"> — {{ doc().title }}</span>
          </a>
        } @else if (link(); as l) {
          <a class="btn btn-primary sm" [href]="l.href" [attr.target]="l.external ? '_blank' : null" [attr.rel]="l.external ? 'noopener' : null" (click)="follow($event, l)">
            {{ lp().openLink }} <span aria-hidden="true">{{ l.external ? '↗' : arrow() }}</span>
            <span class="sr"> — {{ doc().title }}@if (l.external) { {{ lp().newTab }}}</span>
          </a>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      border: 1px solid var(--line);
      border-radius: var(--r2);
      background: var(--surface);
      box-shadow: var(--sh-1);
      overflow: hidden;
      transition: box-shadow 0.3s var(--ease), border-color 0.3s var(--ease), transform 0.3s var(--ease);
    }
    :host:hover { box-shadow: var(--sh-2); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
    :host(.ldoc-book) { grid-template-rows: auto 1fr; }
    :host(.ldoc-book):hover { transform: translateY(-3px); }
    :host(.ldoc-file) { grid-template-columns: 72px minmax(0, 1fr); align-items: start; }
    @media (min-width: 640px) {
      :host(.ldoc-file) { grid-template-columns: 96px minmax(0, 1fr); }
    }
    .ldoc-pic {
      background: var(--tint);
      display: grid;
      place-items: center;
      overflow: hidden;
    }
    :host(.ldoc-book) .ldoc-pic { aspect-ratio: 3 / 4; }
    :host(.ldoc-file) .ldoc-pic { height: 100%; min-height: 96px; }
    .ldoc-pic :is(img, svg) { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ldoc-ic { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--surface); color: var(--accent); box-shadow: var(--sh-1); }
    .ldoc-ic app-icon { display: inline-flex; width: 26px; height: 26px; }
    .ldoc-bd { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .ldoc-tag {
      align-self: flex-start;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--accent);
      background: color-mix(in srgb, var(--accent) 10%, transparent);
      border-radius: 999px;
      padding: 2px 10px;
    }
    h3 { margin: 0; font-size: 1.05rem; line-height: 1.5; color: var(--heading); overflow-wrap: anywhere; }
    .ldoc-by { margin: 0; font-size: 0.9rem; color: var(--text-2); }
    .ldoc-desc {
      margin: 0;
      font-size: 0.93rem;
      color: var(--text-2);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .ldoc-actions { margin-top: auto; padding-top: 10px; display: flex; flex-wrap: wrap; gap: 8px; }
    .ldoc-actions app-icon { display: inline-flex; width: 16px; height: 16px; }
    @media (prefers-reduced-motion: reduce) {
      :host { transition: none; }
      :host(.ldoc-book):hover { transform: none; }
    }
  `,
})
export class LibraryDocComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly router = inject(Router);

  readonly doc = input.required<LibraryDocument>();
  readonly layout = input<'book' | 'file'>('file');

  readonly lp = computed(() => this.localeSvc.dict().libPage);
  readonly arrow = computed(() => (this.localeSvc.locale() === 'ar' ? '←' : '→'));
  /** The uploaded PDF's public id, when the document is one. */
  readonly pdf = computed(() => this.doc().fileAsset?.publicId ?? null);
  readonly link = computed(() => smartLink(this.doc().externalUrl, this.localeSvc.locale()));

  downloadHref(publicId: string): string {
    return `/files/${publicId}?download=1&name=${encodeURIComponent(this.doc().title)}`;
  }

  follow(event: MouseEvent, link: SmartLink): void {
    if (link.external || link.href.startsWith('/files/') || !isPlainClick(event)) return;
    event.preventDefault();
    void this.router.navigateByUrl(link.href);
  }
}
