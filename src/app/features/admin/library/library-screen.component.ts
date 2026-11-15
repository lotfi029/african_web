import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLanguage, AdminLibraryItem, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef, ThumbnailDef } from '../kernel/collection-config';
import { mintPreviewToken } from '../kernel/preview-link';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { publicPageHref } from '../kernel/public-page-link';
import { formatDuration } from '../../../core/format';

const REFRESHABLE_SOURCES = new Set(['youtube', 'soundcloud', 'spotify']);

type LibraryType = 'audio' | 'video' | 'podcast' | 'image';

/**
 * Plan B3's second kernel proof — one thin screen backs all 4 library
 * menu entries via `?type=` (screen -> endpoint map), each mounted with
 * its own `data.libraryType` in `admin.routes.ts`. Exercises the kernel's
 * filter path (unlike `partners`) and the one bespoke affordance this
 * collection needs beyond generic CRUD: resolving `sourceUrl` into an
 * embeddable source before save, via `POST admin/library/resolve`.
 */
@Component({
  selector: 'app-admin-library-screen',
  imports: [CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /library/{{ routeSegment() }}/</span>
        <h1>{{ dict().admin.menu[menuKey()] }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="library"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [transform]="transform"
      [previewLabel]="!isNew() ? dict().admin.preview : null"
      (previewClick)="preview(editing() ?? {})"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    >
      <!-- Doc 46 C3: fetch the cover again from YouTube/SoundCloud/Spotify,
           e.g. when the stored one is missing. Saved server-side at once. -->
      @if (canRefreshCover()) {
        <div adm-editor-extra class="row full">
          <button type="button" class="btn btn-ghost sm" [disabled]="refreshing()" (click)="refreshCover()">{{ dict().admin.media46.refreshCover }}</button>
          <span class="hint">{{ dict().admin.media46.refreshHint }}</span>
        </div>
      }
    </app-inline-editor>
    <div class="panel">
      <app-collection-table collection="library" [rows]="rows()" [total]="total()" [columns]="columns()" [thumbnail]="thumbnail" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminLibraryScreenComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly assetLookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;
  readonly type = toSignal(this.route.data.pipe(map((d) => d['libraryType'] as LibraryType)), { initialValue: 'audio' as LibraryType });
  readonly menuKey = computed(() => (({ audio: 'audios', video: 'videos', podcast: 'podcasts', image: 'images' }) as const)[this.type()]);
  readonly routeSegment = this.menuKey;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), `library/${this.routeSegment()}`));

  readonly rows = signal<AdminLibraryItem[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly languages = signal<AdminLanguage[]>([]);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  readonly refreshing = signal(false);

  /** Only an existing item whose source is a provider the API can ask for
   * artwork; anything else would get 409 COVER_NOT_REFRESHABLE. */
  readonly canRefreshCover = computed(() => {
    const d = this.editing();
    return !this.isNew() && !!d?.['id'] && REFRESHABLE_SOURCES.has(String(d['sourceType'] ?? ''));
  });

  // `.tbl .th` (plan P5, screenshot 12) — resolved through the shared
  // asset cache, same as `inline-editor.component.ts`'s own cover
  // preview, not a second `GET admin/media` fetch.
  readonly thumbnail: ThumbnailDef<AdminLibraryItem> = {
    publicId: (r) => this.assetLookup.byId(r.coverAssetId)?.publicId,
    alt: (r) => r.titleAr,
    kind: (r) => r.type,
  };

  readonly columns = computed<ColumnDef<AdminLibraryItem>[]>(() => {
    const a = this.dict().admin;
    const cols: ColumnDef<AdminLibraryItem>[] = [{ label: a.fTitleAr, value: (r) => r.titleAr, secondary: (r) => r.titleEn, isPrimary: true }, { label: a.fLang, value: (r) => this.languages().find((l) => l.code === r.languageCode)?.nameAr ?? r.languageCode }];
    if (this.type() === 'image') {
      cols.push({ label: a.fDate, value: (r) => r.publishedOn ?? '—', mono: true });
    } else {
      cols.push({ label: a.fDur, value: (r) => formatDuration(r.durationSeconds) || '—', mono: true });
    }
    cols.push({ label: '★', value: (r) => (r.isFeatured ? '★' : '—') });
    return cols;
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const langOptions = this.languages().map((l) => ({ value: l.code, label: `${l.nameAr} · ${l.nativeName}` }));
    const base: FieldDef[] = [
      { name: 'titleAr', label: a.fTitleAr, kind: 'text', required: true, maxLength: 191 },
      { name: 'titleEn', label: a.fTitleEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'nativeTitle', label: a.fNative2, kind: 'text', dir: 'auto', maxLength: 191 },
      { name: 'languageCode', label: a.fLang, kind: 'select', required: true, options: langOptions },
      { name: 'publishedOn', label: a.fDate, kind: 'date' },
      { name: 'presenterAr', label: a.fByAr, kind: 'text', maxLength: 191 },
      { name: 'presenterEn', label: a.fByEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { name: 'coverAssetId', label: a.fCover, kind: 'asset', assetKind: 'image' },
    ];
    if (this.type() === 'podcast') {
      base.push({ name: 'seriesAr', label: a.fSeriesAr, kind: 'text', maxLength: 191 }, { name: 'seriesEn', label: a.fSeriesEn, kind: 'text', dir: 'ltr', maxLength: 191 }, { name: 'episodeNo', label: a.fEp, kind: 'number' });
    }
    if (this.type() !== 'image') {
      base.push({ name: 'durationSeconds', label: a.fDur, kind: 'number' });
    }
    base.push(
      { name: 'sourceUrl', label: a.fSourceUrl, kind: 'text', dir: 'ltr', hint: a.fEmbedNote, required: this.type() !== 'image', full: true, maxLength: 500 },
      { name: 'descriptionAr', label: a.fSumAr, kind: 'textarea', full: true },
      { name: 'descriptionEn', label: a.fSumEn, kind: 'textarea', dir: 'ltr', full: true },
      { name: 'isFeatured', label: a.fMainCard, kind: 'checkbox', hint: a.fMainCardHint },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    );
    return base;
  });

  readonly validate = (d: Record<string, unknown>): string | null => {
    if (!d['languageCode']) return `${this.dict().admin.fLang} — ${this.dict().admin.req}`;
    return null;
  };

  // `type` is fixed per screen (this file backs all 4 library menu
  // entries), never a user-editable field — folded into the body here
  // rather than as a FieldDef, since a `kind:'readonly'` field is
  // deliberately excluded from `buildBody()`'s allow-list.
  readonly transform = (body: Record<string, unknown>): Record<string, unknown> => ({ ...body, type: this.type() });

  constructor() {
    this.assetLookup.ensureLoaded();
    this.api
      .list<PagedResult<AdminLanguage>>('languages', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.languages.set(res.data));
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminLibraryItem>>('library', { type: this.type(), limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({
      type: this.type(),
      titleAr: '',
      titleEn: '',
      nativeTitle: '',
      languageCode: '',
      presenterAr: '',
      presenterEn: '',
      seriesAr: '',
      seriesEn: '',
      episodeNo: null,
      durationSeconds: null,
      publishedOn: '',
      sourceUrl: '',
      coverAssetId: null,
      isPublished: false,
    });
  }

  refreshCover(): void {
    const id = this.editing()?.['id'] as string | undefined;
    if (!id || this.refreshing()) return;
    this.refreshing.set(true);
    this.api
      .raw<AdminLibraryItem>('post', `/library/${id}/refresh-cover`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (item) => {
          this.refreshing.set(false);
          this.assetLookup.refresh();
          // The API saved the new cover already; show the item as stored.
          this.editing.set({ ...item });
          this.load();
          this.toast.show(this.dict().admin.media46.coverRefreshed);
        },
        error: (err: ApiError) => {
          this.refreshing.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  onEdit(row: AdminLibraryItem): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }

  /** Mints a real preview token (plan B6). No dedicated single-item
   * public route exists for library items either (same reasoning as
   * `news.component.ts`'s `preview()`) — surfaces the token rather than
   * a broken link; see kernel/preview-link.ts. */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    if (!id) return;
    mintPreviewToken(this.api, 'library_items', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.toast.show(`${res.token.slice(0, 12)}… (${Math.round(res.expiresInSeconds / 60)}m)`),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
