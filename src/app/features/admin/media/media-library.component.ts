import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpEventType } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { ApiService } from '../../../core/api.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import { formatBytes } from '../../../core/format';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLibraryItem, AdminMediaAsset, AdminMediaIntegrity, AdminMediaUsage, PagedResult } from '../../../core/api-types.admin';
import { AdminAuthService } from '../../../core/admin-auth.service';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { PdfPreviewService } from '../kernel/pdf-preview.service';
import { oversizeMessage, uploadErrorMessage, wasAlreadyInLibrary } from '../kernel/media-upload-feedback';

type AssetUsage = AdminMediaUsage;

/** Where each owner of an asset is edited (doc 46 C3, the `usedBy` list).
 * Library items and documents are resolved per row: the first by the item's
 * type, the second to the governance documents screen. */
const OWNER_ROUTES: Record<string, string[]> = {
  documents: ['/admin', 'governance', 'docs'],
  meetings: ['/admin', 'governance', 'meetings'],
  meeting_attachments: ['/admin', 'governance', 'meetings'],
  posts: ['/admin', 'news'],
  products: ['/admin', 'products'],
  partners: ['/admin', 'partners'],
  members: ['/admin', 'governance', 'members'],
  channels: ['/admin', 'contact'],
  beneficiary_posts: ['/admin', 'beneficiaries'],
  beneficiary_post_attachments: ['/admin', 'beneficiaries'],
  licences: ['/admin', 'licences'],
  // 016: the hero video's thumbnail.
  site_settings: ['/admin', 'hero'],
};

/**
 * `admin/media` — every uploaded file in one place (plan B5). Reuses
 * `AssetLookupService`'s cache (the asset picker fetches the same list),
 * but this screen also owns the alt-text edit and delete flows the
 * picker deliberately doesn't.
 */
@Component({
  selector: 'app-admin-media-library',
  imports: [FormsModule, DialogComponent, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './media-library.component.css',
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.media }}</h1>
        <p>{{ dict().admin.mediaP }}</p>
      </div>
    </div>
    <div class="panel">
      <label class="drop" [class.disabled]="uploading()" [class.over]="dragOver()" (dragover)="onDragOver($event)" (dragleave)="dragOver.set(false)" (drop)="onDrop($event)">
        <input type="file" accept="image/*,application/pdf" [disabled]="uploading()" (change)="onFileInput($event)" />
        <b>{{ dict().admin.dropImg }}</b>
        <span class="fs-82">{{ dict().admin.dropHint }}</span>
      </label>
      @if (uploading()) {
        <p class="hint">{{ dict().admin.upload }}…</p>
        <progress class="adm-upbar" max="100" [value]="progress() ?? 0"></progress>
      }
    </div>

    <!-- Doc 46 C3: admin-only tools. Editors get 403 from the integrity
         check, so it is never called for them. -->
    @if (isAdmin()) {
      <div class="panel ml-tools">
        @if (integrity(); as check) {
          <div class="ml-filter" role="group" [attr.aria-label]="m().missingFiles">
            <button type="button" class="btn btn-quiet sm" [attr.aria-pressed]="!missingOnly()" (click)="missingOnly.set(false)">{{ m().allFiles }}</button>
            <button type="button" class="btn btn-quiet sm" [attr.aria-pressed]="missingOnly()" [disabled]="!check.missingOriginals.length" (click)="missingOnly.set(true)">
              {{ m().missingFiles }} ({{ check.missingOriginals.length }})
            </button>
          </div>
        }
        @if (batch(); as b) {
          <p class="ml-progress" role="status">{{ m().makingPreviews }} {{ b.done }} / {{ b.total }}</p>
        } @else if (missingPreviewCount()) {
          <button type="button" class="btn btn-ghost sm" (click)="createMissingPreviews()">{{ m().makePreviews }} ({{ missingPreviewCount() }})</button>
        }
        @if (batchFailures().length) {
          <div class="ml-fails" role="alert">
            <p>{{ m().previewsFailed }}</p>
            <ul class="ul-indent">
              @for (f of batchFailures(); track f.id) {
                <li><bdi>{{ f.name }}</bdi> — {{ f.reason }}</li>
              }
            </ul>
          </div>
        }
      </div>
    }

    <!-- C3 (docs/39 P2 item 11): the whole page accepts a drop while
         dragging, not only the box above -- window:drop below handles the
         actual file regardless of where it lands; this is just the visual
         cue. pointer-events:none (its own stylesheet) so it never
         intercepts the drop itself. -->
    @if (pageDragOver()) {
      <div class="adm-drop-overlay" aria-hidden="true">
        <div class="adm-drop-overlay-msg">{{ dict().admin.dropImg }}</div>
      </div>
    }
    <div class="panel">
      <div class="mgrid">
        @for (asset of shownAssets(); track asset.id) {
          <div class="masset is-static ml-card" [class.is-missing]="missingById().has(asset.id)" [class.is-new]="highlightId() === asset.id" [attr.data-asset-id]="asset.id">
            <!-- The whole preview opens the file: the lightbox for an image, a new tab for a PDF. -->
            @if (asset.kind === 'image') {
              <button type="button" class="pv" [attr.aria-label]="dict().admin.view + ': ' + asset.originalName" (click)="viewTarget.set(asset)">
                <app-img [publicId]="asset.publicId" [alt]="asset.altAr" kind="generic" />
              </button>
            } @else {
              <a class="pv pv-pdf" [href]="fileUrl(asset.publicId)" target="_blank" rel="noopener" [attr.aria-label]="dict().admin.view + ': ' + asset.originalName">
                @if (asset.previewReady) {
                  <app-img [publicId]="asset.publicId" [alt]="asset.altAr" kind="pdf" [version]="pdfPreview.versionFor(asset.id)" />
                } @else {
                  <span class="pv-ph">PDF</span>
                }
              </a>
            }
            <span class="ml-badges">
              <span class="kb">{{ asset.kind === 'image' ? dict().admin.kindImage : dict().admin.kindPdf }}</span>
              @if (missingById().has(asset.id)) {
                <span class="missing">{{ m().fileMissing }}</span>
              } @else if (asset.kind === 'image' && !asset.altAr?.trim()) {
                <span class="noalt">{{ dict().admin.altMissing }}</span>
              }
            </span>
            @if (missingById().get(asset.id); as missing) {
              <span class="ml-used">
                <b>{{ missing.usedBy.length ? m().usedIn : m().unused }}</b>
                @for (u of missing.usedBy; track u.entity + ':' + u.id) {
                  <button type="button" class="ml-owner" (click)="openOwner(u)">{{ u.label || u.entity + ' #' + u.id }}</button>
                }
              </span>
            }
            <div class="ml-info">
              <b class="ml-name" [title]="asset.originalName"><bdi>{{ asset.originalName }}</bdi></b>
              <span class="ml-meta"><bdi dir="ltr">{{ formatBytes(asset.sizeBytes) }}@if (asset.widthPx && asset.heightPx) { · {{ asset.widthPx }}×{{ asset.heightPx }}}</bdi></span>
            </div>
            <div class="ml-actions">
              @if (asset.kind === 'image') {
                <button type="button" class="btn btn-quiet xs ml-act" (click)="openAlt(asset)"><app-icon name="edit" />{{ dict().admin.edit }}</button>
              }
              <button type="button" class="btn btn-quiet xs ml-act ml-del" (click)="askDelete(asset)"><app-icon name="trash" />{{ dict().admin.del }}</button>
            </div>
          </div>
        }
      </div>
    </div>

    <app-dialog [open]="viewTarget() !== null" [wide]="true" [heading]="dict().admin.view" (close)="viewTarget.set(null)">
      @if (viewTarget(); as asset) {
        <div class="lightbox-img">
          <app-img [publicId]="asset.publicId" [alt]="asset.altAr" sizes="80vw" />
        </div>
      }
    </app-dialog>

    <app-dialog [open]="altTarget() !== null" [heading]="dict().admin.fAlt" (close)="altTarget.set(null)">
      @if (altTarget(); as asset) {
        <div class="img-preview">
          <app-img [publicId]="asset.publicId" [alt]="altAr" />
        </div>
        <div class="adm-note">{{ dict().admin.altReq }}</div>
        <div class="field">
          <label for="aar">{{ dict().admin.fAlt }} (عربي) *</label>
          <input id="aar" [(ngModel)]="altAr" name="altAr" (keydown.enter)="saveAlt(asset)" />
        </div>
        <div class="field mt-12">
          <label for="aen">{{ dict().admin.fAlt }} (English)</label>
          <input id="aen" dir="ltr" [(ngModel)]="altEn" name="altEn" (keydown.enter)="saveAlt(asset)" />
        </div>
        <div class="row mt-18 dlg-actions">
          <button type="button" class="btn btn-primary sm" (click)="saveAlt(asset)">{{ dict().admin.save }}</button>
          <button type="button" class="btn btn-ghost sm" (click)="altTarget.set(null)">{{ dict().admin.cancel }}</button>
        </div>
      }
    </app-dialog>

    <app-dialog [open]="deleteTarget() !== null" [heading]="usages().length ? dict().admin.cantDelete : dict().admin.confirmT" (close)="closeDelete()">
      @if (usages().length) {
        <ul class="ul-indent">
          <!-- docs/42 §5.5: keyed on entity + id — a Beneficiaries post using
               one file as its cover and as an attachment lists it twice
               (beneficiary_posts and beneficiary_post_attachments), and
               ids alone collide across tables. -->
          @for (u of usages(); track u.entity + ':' + u.id) {
            <li>{{ u.label }}</li>
          }
        </ul>
      } @else {
        <p>{{ dict().admin.confirmP }}</p>
      }
      <div class="row mt-18">
        @if (!usages().length) {
          <button type="button" class="btn btn-danger sm" (click)="confirmDelete()">{{ dict().admin.yes }}</button>
        }
        <button type="button" class="btn btn-ghost sm" (click)="closeDelete()">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminMediaLibraryComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly publicApi = inject(ApiService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lookup = inject(AssetLookupService);
  protected readonly pdfPreview = inject(PdfPreviewService);
  private readonly router = inject(Router);
  readonly isAdmin = inject(AdminAuthService).isAdmin;

  readonly dict = this.localeSvc.dict;
  readonly m = computed(() => this.dict().admin.media46);

  /** `GET admin/media/integrity` — admin only; null until loaded. */
  readonly integrity = signal<AdminMediaIntegrity | null>(null);
  readonly missingOnly = signal(false);
  readonly missingById = computed(() => new Map((this.integrity()?.missingOriginals ?? []).map((a) => [a.id, a])));
  readonly shownAssets = computed(() => {
    const all = this.lookup.assets();
    return this.missingOnly() ? all.filter((a) => this.missingById().has(a.id)) : all;
  });

  /** "Create missing previews" (doc 46 C3): progress while running. */
  readonly batch = signal<{ done: number; total: number } | null>(null);
  readonly batchFailures = signal<{ id: string; name: string; reason: string }[]>([]);
  readonly missingPreviewCount = computed(() => this.lookup.assets().filter((a) => a.kind === 'pdf' && !a.previewReady && !this.missingById().has(a.id)).length);
  readonly dragOver = signal(false);
  readonly uploading = signal(false);
  /** The card the last upload landed on — new, or the one it duplicated. */
  readonly highlightId = signal<string | null>(null);
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;
  /** 0-100, or null while nothing is uploading. */
  readonly progress = signal<number | null>(null);

  readonly viewTarget = signal<AdminMediaAsset | null>(null);

  readonly altTarget = signal<AdminMediaAsset | null>(null);
  altAr = '';
  altEn = '';

  readonly deleteTarget = signal<AdminMediaAsset | null>(null);
  readonly usages = signal<AssetUsage[]>([]);

  // C3: the page-wide drop target. A plain counter, not a boolean flipped
  // on enter/leave — the browser fires dragenter/dragleave once per
  // element the cursor crosses (including every child of the drop
  // overlay/box), so a naive "set false on the first dragleave" flickers
  // the overlay off while the cursor is still over the page, just moving
  // between descendants.
  private dragDepth = 0;
  readonly pageDragOver = signal(false);
  private readonly anyDialogOpen = computed(() => this.viewTarget() !== null || this.altTarget() !== null || this.deleteTarget() !== null);

  constructor() {
    this.lookup.ensureLoaded();
    // The role is known once the session has loaded; ask only as an admin.
    effect(() => {
      if (this.isAdmin()) untracked(() => this.loadIntegrity());
    });
  }

  private loadIntegrity(): void {
    this.api
      .raw<AdminMediaIntegrity>('get', '/media/integrity')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.integrity.set(res), error: () => this.integrity.set(null) });
  }

  /** Every media row, all pages — the lookup cache stops at 100. */
  private async allAssets(): Promise<AdminMediaAsset[]> {
    const out: AdminMediaAsset[] = [];
    for (let page = 1; ; page++) {
      const res = await firstValueFrom(this.api.list<PagedResult<AdminMediaAsset>>('media', { limit: 100, page }));
      out.push(...res.data);
      if (!res.data.length || out.length >= res.total) return out;
    }
  }

  /**
   * Doc 46 C3: renders and uploads a preview for every PDF that has none,
   * one at a time. Stops on the first 401 (the session ended); any other
   * failure is listed at the end and the loop carries on. PDFs whose file
   * is missing are skipped: there is nothing to render.
   */
  async createMissingPreviews(): Promise<void> {
    if (this.batch()) return;
    this.batchFailures.set([]);
    let todo: AdminMediaAsset[];
    try {
      todo = (await this.allAssets()).filter((a) => a.kind === 'pdf' && !a.previewReady && !this.missingById().has(a.id));
    } catch (err) {
      const e = err as ApiError;
      this.toast.show(e.uiMessage ?? messageFor(e.code, this.localeSvc.locale()), true);
      return;
    }
    const failures: { id: string; name: string; reason: string }[] = [];
    this.batch.set({ done: 0, total: todo.length });
    for (const [i, asset] of todo.entries()) {
      try {
        await this.pdfPreview.create(asset);
      } catch (err) {
        const e = err as ApiError;
        if (e?.status === 401) {
          this.toast.show(messageFor('UNAUTHENTICATED', this.localeSvc.locale()), true);
          break;
        }
        failures.push({ id: asset.id, name: asset.originalName, reason: e?.uiMessage ?? (e instanceof Error ? e.message : messageFor(e?.code, this.localeSvc.locale())) });
      }
      this.batch.set({ done: i + 1, total: todo.length });
    }
    this.batch.set(null);
    this.batchFailures.set(failures);
    this.lookup.refresh();
    if (!failures.length) this.toast.show(this.m().previewsDone);
  }

  /** Opens the admin screen that owns an asset (the `usedBy` list). */
  openOwner(u: AssetUsage): void {
    if (u.entity === 'library_items') {
      this.api
        .get<AdminLibraryItem>('library', u.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (item) => this.router.navigate(['/admin', 'library', `${item.type}s`]),
          error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
        });
      return;
    }
    const route = OWNER_ROUTES[u.entity];
    if (route) this.router.navigate(route);
  }

  private static hasFiles(event: DragEvent): boolean {
    return !!event.dataTransfer?.types?.includes('Files');
  }

  @HostListener('window:dragenter', ['$event'])
  onWindowDragEnter(event: DragEvent): void {
    if (this.anyDialogOpen() || !AdminMediaLibraryComponent.hasFiles(event)) return;
    event.preventDefault();
    this.dragDepth++;
    this.pageDragOver.set(true);
  }

  @HostListener('window:dragover', ['$event'])
  onWindowDragOver(event: DragEvent): void {
    if (this.anyDialogOpen() || !AdminMediaLibraryComponent.hasFiles(event)) return;
    event.preventDefault(); // required on every dragover, or the browser refuses the eventual drop
  }

  @HostListener('window:dragleave', ['$event'])
  onWindowDragLeave(event: DragEvent): void {
    if (this.anyDialogOpen() || !AdminMediaLibraryComponent.hasFiles(event)) return;
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.pageDragOver.set(false);
  }

  @HostListener('window:drop', ['$event'])
  onWindowDrop(event: DragEvent): void {
    if (this.anyDialogOpen() || !AdminMediaLibraryComponent.hasFiles(event)) return;
    event.preventDefault();
    this.dragDepth = 0;
    this.pageDragOver.set(false);
    // The drop box's own (drop) handler (onDrop below) already covers a
    // drop directly on it and stops the event there — see that method's
    // comment — so by the time a drop event reaches window level, it
    // landed somewhere else on the page.
    const file = event.dataTransfer?.files?.[0];
    if (file) this.upload(file);
  }

  readonly formatBytes = formatBytes;

  fileUrl(publicId: string): string {
    return this.publicApi.fileUrl(publicId, 'full');
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    // Stops here, not at window level too (onWindowDrop above) — drop
    // events bubble, and without this a drop directly on the box would
    // fire both handlers and try to upload the same file twice.
    event.stopPropagation();
    this.dragOver.set(false);
    this.dragDepth = 0;
    this.pageDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.upload(file);
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Cleared so choosing the same file again still fires `change`.
    input.value = '';
    if (file) this.upload(file);
  }

  private upload(file: File): void {
    if (this.uploading()) return;
    if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
      this.toast.show(this.dict().admin.svgReject, true);
      return;
    }
    const tooBig = oversizeMessage(file, this.dict().admin);
    if (tooBig) {
      this.toast.show(tooBig, true);
      return;
    }
    const knownIds = this.lookup.assets().map((a) => a.id);
    this.uploading.set(true);
    this.progress.set(0);
    this.api
      .uploadWithProgress<AdminMediaAsset>(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.progress.set(Math.round((100 * event.loaded) / event.total));
          } else if (event.type === HttpEventType.Response) {
            this.uploading.set(false);
            this.progress.set(null);
            const asset = event.body as AdminMediaAsset;
            const existed = wasAlreadyInLibrary(asset.id, knownIds, event.status);
            this.lookup.upsert(asset);
            this.lookup.refresh();
            this.toast.show(existed ? this.m().alreadyInLibrary : this.m().uploaded);
            this.showCard(asset.id);
            // Doc 46 C3: a PDF gets its first-page preview right away.
            this.pdfPreview.afterUpload(asset, file);
            // Re-uploading the bytes of a missing file restores it in place.
            if (this.isAdmin() && this.missingById().has(asset.id)) this.loadIntegrity();
            if (asset.kind === 'image' && !asset.altAr?.trim()) this.openAlt(asset);
          }
        },
        error: (err: ApiError) => {
          this.uploading.set(false);
          this.progress.set(null);
          this.toast.show(uploadErrorMessage(err, this.dict().admin, messageFor(err.code, this.localeSvc.locale())), true);
        },
      });
  }

  /** Scrolls the card into view and outlines it for a few seconds. */
  private showCard(id: string): void {
    this.missingOnly.set(false);
    this.highlightId.set(id);
    clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.highlightId.set(null), 6000);
    setTimeout(() => document.querySelector(`[data-asset-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  openAlt(asset: AdminMediaAsset): void {
    this.altAr = asset.altAr ?? '';
    this.altEn = asset.altEn ?? '';
    this.altTarget.set(asset);
  }

  saveAlt(asset: AdminMediaAsset): void {
    const ar = this.altAr.trim();
    if (!ar) {
      this.toast.show(this.dict().admin.altReq, true);
      return;
    }
    this.api
      .raw<AdminMediaAsset>('patch', `/media/${asset.id}`, { altAr: ar, altEn: this.altEn.trim() || null })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.altTarget.set(null);
          this.toast.show(this.dict().admin.saved);
          this.lookup.refresh();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  askDelete(asset: AdminMediaAsset): void {
    this.usages.set([]);
    this.deleteTarget.set(asset);
  }

  closeDelete(): void {
    this.deleteTarget.set(null);
    this.usages.set([]);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.api
      .raw<void>('delete', `/media/${target.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.closeDelete();
          this.toast.show(this.dict().admin.deleted);
          this.lookup.refresh();
        },
        error: (err: ApiError) => {
          if (err.status === 409 && Array.isArray((err.error as { usages?: unknown })?.usages)) {
            this.usages.set((err.error as { usages: AssetUsage[] }).usages);
            return;
          }
          this.closeDelete();
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
