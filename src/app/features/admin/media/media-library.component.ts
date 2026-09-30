import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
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
import type { AdminMediaAsset } from '../../../core/api-types.admin';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';

interface AssetUsage {
  entity: string;
  id: string;
  label: string;
}

/**
 * `admin/media` — every uploaded file in one place (plan B5). Reuses
 * `AssetLookupService`'s cache (the asset picker fetches the same list),
 * but this screen also owns the alt-text edit and delete flows the
 * picker deliberately doesn't.
 */
@Component({
  selector: 'app-admin-media-library',
  imports: [FormsModule, DialogComponent, ImgComponent],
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
        @for (asset of lookup.assets(); track asset.id) {
          <div class="masset is-static" [title]="asset.originalName">
            <span class="kb">{{ asset.kind === 'image' ? dict().admin.kindImage : dict().admin.kindPdf }}</span>
            @if (asset.kind === 'image' && !asset.altAr?.trim()) {
              <span class="noalt">{{ dict().admin.altMissing }}</span>
            }
            <span class="pv">
              @if (asset.kind === 'image') {
                <app-img [publicId]="asset.publicId" [alt]="asset.altAr" />
              } @else {
                <span>PDF</span>
              }
            </span>
            <span class="mt">
              <span><bdi dir="ltr">{{ formatBytes(asset.sizeBytes) }}</bdi></span>
              <span class="row g4 mt-6">
                @if (asset.kind === 'image') {
                  <button type="button" class="btn btn-quiet xs" (click)="viewTarget.set(asset)">{{ dict().admin.view }}</button>
                } @else {
                  <a class="btn btn-quiet xs" [href]="fileUrl(asset.publicId)" target="_blank" rel="noopener">{{ dict().admin.view }}</a>
                }
                @if (asset.kind === 'image') {
                  <button type="button" class="btn btn-quiet xs" (click)="openAlt(asset)">{{ dict().admin.edit }}</button>
                }
                <button type="button" class="btn btn-danger xs" (click)="askDelete(asset)">{{ dict().admin.del }}</button>
              </span>
            </span>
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
          <input id="aar" [(ngModel)]="altAr" name="altAr" />
        </div>
        <div class="field mt-12">
          <label for="aen">{{ dict().admin.fAlt }} (English)</label>
          <input id="aen" dir="ltr" [(ngModel)]="altEn" name="altEn" />
        </div>
        <div class="row mt-18">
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

  readonly dict = this.localeSvc.dict;
  readonly dragOver = signal(false);
  readonly uploading = signal(false);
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
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.upload(file);
  }

  private upload(file: File): void {
    if (this.uploading()) return;
    if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
      this.toast.show(this.dict().admin.svgReject, true);
      return;
    }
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
            this.lookup.refresh();
            this.toast.show(this.dict().admin.saved);
            if (asset.kind === 'image' && !asset.altAr?.trim()) this.openAlt(asset);
          }
        },
        error: (err: ApiError) => {
          this.uploading.set(false);
          this.progress.set(null);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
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
