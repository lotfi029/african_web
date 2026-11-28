import { ChangeDetectionStrategy, Component, DestroyRef, RESPONSE_INIT, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { safeEmbedUrl } from '../../core/embed-url';
import { formatDuration } from '../../core/format';
import { LIBRARY_TYPE_BY_SLUG, LIBRARY_TYPES, type LibrarySlug } from '../../core/nav-data';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { LibraryCardComponent } from '../../shared/ui/library-card/library-card.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import type { Language, LibraryFeedRow, Paginated } from '../../core/api-types.public';
import type { LibraryItemResult } from './library-item.resolver';

const PROVIDER: Record<string, string> = { youtube: 'YouTube', soundcloud: 'SoundCloud', spotify: 'Spotify' };
/** Each provider's player height for audio (Spotify's episode player is taller). */
const AUDIO_FRAME: Record<string, number> = { soundcloud: 166, spotify: 232 };

/**
 * Library redesign — the page every library entry now has
 * (`/:lang/library/item/:slug` for audio/video/podcast/image,
 * `/:lang/library/doc/:slug` for books and files), so an entry can be
 * shared and indexed. The provider's player (only ever from `embedUrl`,
 * through safeEmbedUrl), the photo, or the book's read/download actions;
 * then the title, its own-language title, who presented or wrote it, the
 * description, and "more in this language" beside it.
 */
@Component({
  selector: 'app-library-item',
  imports: [RouterLink, EmptyStateComponent, IconComponent, ImgComponent, LibraryCardComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .li { max-width: 1200px; margin: 0 auto; padding: 30px 20px 64px; }
    .li-cols { display: flex; gap: 32px; flex-wrap: wrap; align-items: flex-start; margin-top: 16px; }
    .li-main { flex: 999 1 600px; min-width: 0; display: flex; flex-direction: column; gap: 18px; }
    .li-side { flex: 1 1 280px; display: flex; flex-direction: column; gap: 12px; }
    .li-side h2 { font-size: 1.1rem; margin: 0 0 4px; }
    .li-side ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .li-stage { border-radius: var(--r3); overflow: hidden; background: var(--teal-900); }
    .li-stage.video { aspect-ratio: 16 / 9; }
    .li-stage iframe { width: 100%; height: 100%; border: 0; display: block; }
    /* Heights are classes, not [style.height.px]: the CSP is nonce-only for
       styles, so a server-rendered style="…" attribute is dropped until hydration. */
    .li-stage.audio { background: transparent; height: 166px; }
    .li-stage.audio.tall { height: 232px; }
    .li-stage.photo { background: var(--tint); }
    .li-stage.photo app-img, .li-stage.photo img { display: block; width: 100%; height: auto; max-height: 78vh; object-fit: contain; }
    .li-doc { display: flex; gap: 22px; align-items: flex-start; flex-wrap: wrap; }
    .li-doc-pic { flex: 0 0 200px; aspect-ratio: 3 / 4; border-radius: var(--r2); overflow: hidden; background: var(--tint); display: grid; place-items: center; color: var(--accent); }
    /* Pinned to the frame: its height comes from aspect-ratio, which a height:100% child can't resolve against. */
    .li-doc-pic { position: relative; }
    .li-doc-pic > app-img { position: absolute; inset: 0; display: block; }
    .li-doc-pic app-icon { width: 48px; height: 48px; }
    .li-note { padding: 18px; border-radius: var(--r2); background: var(--tint); color: var(--text-2); margin: 0; }
    .li-tags { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .li-tag { font-size: 0.78rem; font-weight: 600; border-radius: 999px; padding: 3px 10px; color: var(--sand-text); background: var(--tint); }
    .li-tag.type { color: var(--accent); background: var(--accent-bg); }
    .li-dur { font-size: 0.85rem; color: var(--muted); direction: ltr; }
    .li h1 { margin: 6px 0 0; font-size: clamp(1.6rem, 3.4vw, 2.1rem); line-height: 1.4; }
    .li-nat { margin: 4px 0 0; font-size: 1.05rem; color: var(--text-2); }
    .li-meta { margin: 8px 0 0; color: var(--muted); }
    .li-desc { margin: 0; line-height: 1.9; color: var(--text-2); max-width: 72ch; white-space: pre-line; }
    .li-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .li-actions app-icon { width: 16px; height: 16px; }
    .li-doc .li-actions { align-self: center; }
  `,
  template: `
    @if (row(); as r) {
      <article class="li">
        <nav class="crumbs" [attr.aria-label]="dict().nav.library">
          <a [routerLink]="['/', locale(), 'library', 'all']">{{ dict().lib2.title }}</a><span aria-hidden="true">/</span>
          <a [routerLink]="['/', locale(), 'library', sectionSlug()]">{{ dict().lib[sectionSlug()] }}</a><span aria-hidden="true">/</span>
          <span>{{ r.title }}</span>
        </nav>
        @if (isPreview()) {
          <p class="preview-note" role="note">{{ dict().lib2.previewNote }}</p>
        }
        <div class="li-cols">
          <div class="li-main">
            @if (r.kind === 'item') {
              @if (r.type === 'image') {
                <div class="li-stage photo">
                  <app-img [publicId]="r.coverAsset?.publicId" [alt]="r.coverAsset?.alt ?? r.title" [width]="r.coverAsset?.widthPx ?? null" [height]="r.coverAsset?.heightPx ?? null" sizes="(min-width: 1100px) 800px, 100vw" kind="image" [priority]="true" />
                </div>
              } @else if (embed(); as src) {
                <div class="li-stage" [class.video]="isVideoFrame()" [class.audio]="!isVideoFrame()" [class.tall]="!isVideoFrame() && audioHeight() > 166">
                  <iframe [src]="src" [title]="r.title" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>
                </div>
              } @else {
                <p class="li-note">{{ dict().lib2.noPlayer }}</p>
              }
            } @else {
              <div class="li-doc">
                <div class="li-doc-pic">
                  @if (r.coverAsset; as cover) {
                    <app-img [publicId]="cover.publicId" [alt]="cover.alt ?? r.title" [width]="cover.widthPx" [height]="cover.heightPx" sizes="200px" [priority]="true" />
                  } @else if (r.fileAsset?.previewReady) {
                    <app-img [publicId]="r.fileAsset!.publicId" alt="" kind="pdf" [width]="r.fileAsset!.widthPx" [height]="r.fileAsset!.heightPx" sizes="200px" [priority]="true" />
                  } @else {
                    <app-icon [name]="r.type === 'book' ? 'book' : 'file'" aria-hidden="true" />
                  }
                </div>
                <div class="li-actions">
                  @if (r.fileAsset; as f) {
                    <a class="btn btn-primary" [href]="'/files/' + f.publicId + '?inline=1'" target="_blank" rel="noopener">{{ dict().lib2.read }}<span class="sr"> {{ dict().libPage.newTab }}</span></a>
                    <a class="btn btn-ghost" [href]="'/files/' + f.publicId + '?download=1&name=' + encode(r.title)" download><app-icon name="download" /> {{ dict().lib2.download }}</a>
                  } @else if (r.url) {
                    <a class="btn btn-primary" [href]="r.url" [attr.target]="r.isExternal ? '_blank' : null" [attr.rel]="r.isExternal ? 'noopener' : null">
                      {{ dict().lib2.open }} @if (r.isExternal) { <span aria-hidden="true">↗</span><span class="sr">{{ dict().libPage.newTab }}</span> }
                    </a>
                  }
                </div>
              </div>
            }

            <div>
              <div class="li-tags">
                <span class="li-tag type">{{ dict().lib2.types[r.type] }}</span>
                @if (language(); as l) {
                  <span class="li-tag" [attr.dir]="l.direction">{{ l.nativeName }}</span>
                }
                @if (duration(); as d) {
                  <span class="li-dur">{{ d }}</span>
                }
              </div>
              <h1>{{ r.title }}</h1>
              @if (r.kind === 'item' && r.nativeTitle) {
                <p class="li-nat" [attr.dir]="language()?.direction ?? 'auto'">{{ r.nativeTitle }}</p>
              }
              @if (byline(); as by) {
                <p class="li-meta">{{ by }}</p>
              }
            </div>
            @if (r.description) {
              <p class="li-desc">{{ r.description }}</p>
            }
            <div class="li-actions">
              <button type="button" class="btn btn-ghost" (click)="copyLink()">{{ copied() ? dict().lib2.copied : dict().lib2.copy }}</button>
              @if (r.kind === 'item' && providerName(); as p) {
                @if (r.sourceUrl) {
                  <a class="btn btn-ghost" [href]="r.sourceUrl" target="_blank" rel="noopener noreferrer">{{ dict().lib2.openOn.replace('{p}', p) }} <span aria-hidden="true">↗</span></a>
                }
              }
            </div>
          </div>

          @if (related().length) {
            <aside class="li-side" [attr.aria-label]="relatedTitle()">
              <h2>{{ relatedTitle() }}</h2>
              <ul role="list">
                @for (rel of related(); track rel.kind + rel.id) {
                  <li><app-library-card [row]="rel" [mixed]="true" [languageLabel]="language()?.nativeName ?? null" [nativeDir]="language()?.direction ?? 'ltr'" /></li>
                }
              </ul>
            </aside>
          }
        </div>
      </article>
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().lib2.itemError" />
      </div>
    }
  `,
})
export class LibraryItemComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly result = toSignal(this.route.data.pipe(map((d) => d['result'] as LibraryItemResult)));
  readonly isPreview = toSignal(this.route.queryParamMap.pipe(map((q) => !!q.get('preview'))), { initialValue: false });
  readonly row = computed<LibraryFeedRow | null>(() => {
    const r = this.result();
    return r && 'row' in r ? r.row : null;
  });
  readonly notFound = computed(() => !!this.result() && 'notFound' in this.result()!);
  readonly failed = computed(() => !!this.result() && 'error' in this.result()!);

  private readonly languages = toSignal(this.api.get<Language[]>('/languages').pipe(catchError(() => of([] as Language[]))), { initialValue: [] as Language[] });
  readonly language = computed(() => {
    const code = this.row()?.languageCode;
    return code ? (this.languages().find((l) => l.code === code) ?? null) : null;
  });

  readonly sectionSlug = computed<LibrarySlug>(() => {
    const type = this.row()?.type ?? 'audio';
    return LIBRARY_TYPES.find((s) => LIBRARY_TYPE_BY_SLUG[s] === type) ?? 'audios';
  });

  readonly embed = computed(() => {
    const r = this.row();
    const url = r?.kind === 'item' ? safeEmbedUrl(r.embedUrl) : null;
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
  /** Video, and a podcast published on YouTube, get the 16:9 stage; audio players have a fixed height. */
  readonly isVideoFrame = computed(() => {
    const r = this.row();
    return r?.kind === 'item' && (r.type === 'video' || r.sourceType === 'youtube');
  });
  readonly audioHeight = computed(() => {
    const r = this.row();
    return (r?.kind === 'item' && AUDIO_FRAME[r.sourceType]) || 166;
  });
  readonly providerName = computed(() => {
    const r = this.row();
    return r?.kind === 'item' ? (PROVIDER[r.sourceType] ?? null) : null;
  });
  readonly duration = computed(() => {
    const r = this.row();
    return r?.kind === 'item' ? formatDuration(r.durationSeconds) : '';
  });
  readonly byline = computed(() => {
    const r = this.row();
    const d = this.dict().lib2;
    if (!r) return null;
    if (r.kind === 'document') return r.author ? `${d.author}: ${r.author}` : null;
    const parts = [r.presenter ? `${d.by}: ${r.presenter}` : null, r.series, r.episodeNo ? d.ep.replace('{n}', String(r.episodeNo)) : null, r.publishedOn ? `${d.published}: ${r.publishedOn}` : null];
    return parts.filter(Boolean).join(' · ') || null;
  });

  /** "More in <language>" (or more of the same type when the entry has no language). */
  readonly related = signal<LibraryFeedRow[]>([]);
  readonly relatedTitle = computed(() => {
    const l = this.language();
    return l ? this.dict().lib2.more.replace('{lang}', l.nativeName) : this.dict().lib2.moreType.replace('{type}', this.dict().lib[this.sectionSlug()]);
  });

  readonly copied = signal(false);

  constructor() {
    effect(() => {
      const r = this.row();
      untracked(() => this.loadRelated(r));
    });

    effect(() => {
      const r = this.row();
      const failed = this.failed();
      const preview = this.isPreview();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!r) return;
        const cover = r.coverAsset;
        this.seo.set({
          title: `${r.title} — ${this.dict().lib[this.sectionSlug()]}`,
          description: r.description?.slice(0, 160) ?? this.dict().libPage[this.sectionSlug()].lede,
          path: `/library/${r.kind === 'item' ? 'item' : 'doc'}/${r.slug}`,
          locale,
          image: cover ? `${environment.siteOrigin}/files/${cover.publicId}/full` : undefined,
          robots: preview ? 'noindex' : undefined,
          ogType: 'article',
        });
      });
    });
  }

  private loadRelated(r: LibraryFeedRow | null): void {
    this.related.set([]);
    if (!r) return;
    const req = r.languageCode
      ? this.api.get<Paginated<LibraryFeedRow>>('/library/all', { itemLang: r.languageCode, limit: 7 })
      : this.api.get<Paginated<LibraryFeedRow>>('/library/all', { limit: 7 });
    req
      .pipe(
        map((res) => res.data.filter((x) => !(x.kind === r.kind && x.id === r.id)).slice(0, 5)),
        catchError(() => of([] as LibraryFeedRow[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rows) => this.related.set(rows));
  }

  encode(value: string): string {
    return encodeURIComponent(value);
  }

  /**
   * Click-only, so always in the browser. The page's own origin, not
   * environment.siteOrigin: in development that is http://localhost:4200,
   * which another device (a phone on the same network) cannot open.
   * navigator.clipboard exists only on secure origins, so plain-http (a
   * phone testing over the LAN) falls back to a selected textarea.
   */
  copyLink(): void {
    const r = this.row();
    if (!r || typeof document === 'undefined') return;
    const url = `${location.origin}/${this.locale()}/library/${r.kind === 'item' ? 'item' : 'doc'}/${r.slug}`;
    const done = () => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done, () => this.copyFallback(url) && done());
    } else if (this.copyFallback(url)) {
      done();
    }
  }

  private copyFallback(text: string): boolean {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
