import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import { formatBytes } from '../../../core/format';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMediaAsset } from '../../../core/api-types.admin';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { AssetLookupService } from './asset-lookup.service';
import { PdfPreviewService } from './pdf-preview.service';
import { oversizeMessage, uploadErrorMessage, wasAlreadyInLibrary } from './media-upload-feedback';

/**
 * The picker every `kind:'asset'` field opens (plan B5, replacing the
 * plain id-text-input placeholder from B3/B4). Ports the prototype's
 * `openPicker`/`pickAsset`: a grid of existing files plus an inline
 * dropzone, and the one hard rule enforced at this exact point — an
 * image with no Arabic alt text cannot be picked, not just flagged after
 * the fact (ground truth: "alt-text enforcement at the picker", never cut).
 *
 * `visibleAssets` below enforces that rule by *not listing* an alt-less
 * image here at all (an incomplete asset has no business being offered as
 * a choice), rather than listing it and blocking the click — this picker
 * is a "choose a finished file" surface, not a place to triage the
 * library's gaps; `/admin/media` (`media-library.component.ts`) is, and
 * keeps showing every image regardless of alt-text status so there is
 * somewhere to actually fix one. The one case that still needs an
 * in-context alt-text prompt is a *brand new* upload, made right here,
 * mid-pick — `upload()` below still opens the alt-edit dialog for that,
 * since asking then and there beats finishing the upload only to have the
 * file vanish from the grid it was just added to. That dialog is the same
 * shape as `media-library.component.ts`'s `openAlt`/`saveAlt` (deliberately
 * not shared as a component — the two screens close/refresh differently,
 * see `saveAlt` below), nested inside this one via a second `<app-dialog>`.
 * `DialogStackService`'s own doc comment already accounts for stacked
 * dialogs (this picker itself opens nested inside an editor form's dialog
 * today), and `DialogComponent` now clears any `inert` a dialog inherits
 * from an ancestor's isolation pass the moment it opens, so a third level
 * here needs no further changes to either.
 */
@Component({
  selector: 'app-asset-picker',
  imports: [FormsModule, DialogComponent, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [open]="open()" [heading]="dict().admin.pickT" [wide]="true" (close)="close.emit()">
      <label class="drop" [class.disabled]="uploading()" [class.over]="dragOver()" (dragover)="onDragOver($event)" (dragleave)="dragOver.set(false)" (drop)="onDrop($event)">
        <input type="file" [accept]="acceptAttr()" [disabled]="uploading()" (change)="onFileInput($event)" />
        <b>{{ dict().admin.dropImg }}</b>
        <span class="fs-82">{{ dict().admin.dropHint }}</span>
      </label>
      @if (uploading()) {
        <p class="hint">{{ dict().admin.upload }}…</p>
      }
      <div class="mgrid mt-16">
        @for (asset of visibleAssets(); track asset.id) {
          <button type="button" class="masset" [title]="asset.originalName" (click)="pick(asset)">
            <span class="kb">{{ asset.kind === 'image' ? dict().admin.kindImage : dict().admin.kindPdf }}</span>
            <span class="pv">
              @if (asset.kind === 'image') {
                <app-img [publicId]="asset.publicId" [alt]="asset.altAr" />
              } @else {
                <span>PDF</span>
              }
            </span>
            <span class="mt">
              <span><bdi dir="ltr">{{ formatBytes(asset.sizeBytes) }}</bdi></span>
            </span>
          </button>
        }
      </div>
      <div class="row mt-18">
        <button type="button" class="btn btn-quiet sm" (click)="picked.emit(null)">{{ dict().admin.none }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="close.emit()">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>

    <app-dialog [open]="altTarget() !== null" [heading]="dict().admin.fAlt" (close)="altTarget.set(null)">
      @if (altTarget(); as asset) {
        <div class="img-preview">
          <app-img [publicId]="asset.publicId" [alt]="altAr" />
        </div>
        <div class="adm-note">{{ dict().admin.altReq }}</div>
        <div class="field">
          <label for="paar">{{ dict().admin.fAlt }} (عربي) *</label>
          <input id="paar" [(ngModel)]="altAr" name="altAr" (keydown.enter)="saveAlt(asset)" />
        </div>
        <div class="field mt-12">
          <label for="paen">{{ dict().admin.fAlt }} (English)</label>
          <input id="paen" dir="ltr" [(ngModel)]="altEn" name="altEn" (keydown.enter)="saveAlt(asset)" />
        </div>
        <div class="row mt-18 dlg-actions">
          <button type="button" class="btn btn-primary sm" (click)="saveAlt(asset)">{{ dict().admin.save }}</button>
          <button type="button" class="btn btn-ghost sm" (click)="altTarget.set(null)">{{ dict().admin.cancel }}</button>
        </div>
      }
    </app-dialog>
  `,
})
export class AssetPickerComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lookup = inject(AssetLookupService);
  private readonly pdfPreview = inject(PdfPreviewService);

  readonly dict = this.localeSvc.dict;

  readonly open = input.required<boolean>();
  /** Restricts both the grid and the upload `accept` attribute — a cover
   * image field shouldn't offer to attach a PDF minutes file, and vice
   * versa. Undefined shows everything. */
  readonly kindFilter = input<'image' | 'pdf' | undefined>(undefined);

  readonly close = output<void>();
  readonly picked = output<string | null>();

  readonly dragOver = signal(false);
  readonly uploading = signal(false);

  readonly altTarget = signal<AdminMediaAsset | null>(null);
  altAr = '';
  altEn = '';

  // Excludes an alt-less image outright (not just PDFs, which have no
  // alt-text concept at all) — see this class's own doc comment for why
  // this list is "already usable" rather than "everything, with some
  // items blocked". `pick()` no longer needs to guard against an
  // alt-less image reaching it, since one can never appear in this list.
  readonly visibleAssets = computed(() => {
    const filter = this.kindFilter();
    const byKind = filter ? this.lookup.assets().filter((a) => a.kind === filter) : this.lookup.assets();
    return byKind.filter((a) => a.kind !== 'image' || a.altAr?.trim());
  });

  readonly acceptAttr = computed(() => (this.kindFilter() === 'image' ? 'image/*' : this.kindFilter() === 'pdf' ? 'application/pdf' : 'image/*,application/pdf'));

  constructor() {
    this.lookup.ensureLoaded();
  }

  readonly formatBytes = formatBytes;

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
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
    this.api
      .upload<AdminMediaAsset>(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (asset) => {
          this.uploading.set(false);
          if (wasAlreadyInLibrary(asset.id, knownIds)) this.toast.show(this.dict().admin.media46.alreadyInLibrary);
          this.lookup.upsert(asset);
          this.lookup.refresh();
          // Doc 46 C3: a PDF gets its first-page preview right away.
          this.pdfPreview.afterUpload(asset, file);
          // Was a toast-and-dead-end: the file landed in the grid with no
          // alt text and no way to add it without leaving this dialog.
          // Opening the same alt-edit dialog the picker now owns (below)
          // lets the upload finish in one motion instead of two trips.
          if (asset.kind === 'image' && !asset.altAr?.trim()) {
            this.openAlt(asset);
            return;
          }
          this.picked.emit(asset.id);
        },
        error: (err: ApiError) => {
          this.uploading.set(false);
          this.toast.show(uploadErrorMessage(err, this.dict().admin, messageFor(err.code, this.localeSvc.locale())), true);
        },
      });
  }

  pick(asset: AdminMediaAsset): void {
    this.picked.emit(asset.id);
  }

  openAlt(asset: AdminMediaAsset): void {
    this.altAr = asset.altAr ?? '';
    this.altEn = asset.altEn ?? '';
    this.altTarget.set(asset);
  }

  /**
   * Unlike `media-library.component.ts`'s `saveAlt` (which just closes and
   * refreshes — that screen isn't picking anything), a successful save
   * here also emits `picked`: this dialog only ever opens from `upload()`
   * now (see `visibleAssets` — an existing alt-less image is never in the
   * grid to click), so the asset it's editing is always the one the
   * caller just uploaded to pick. Auto-selecting it on save completes
   * that in one step instead of leaving the picker open for a second
   * click on a file that is now, finally, visible in the grid.
   */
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
          this.lookup.refresh();
          this.picked.emit(asset.id);
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }
}
