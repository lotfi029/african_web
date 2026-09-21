import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMediaAsset } from '../../../core/api-types.admin';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { AssetLookupService } from './asset-lookup.service';

/**
 * The picker every `kind:'asset'` field opens (plan B5, replacing the
 * plain id-text-input placeholder from B3/B4). Ports the prototype's
 * `openPicker`/`pickAsset`: a grid of existing files plus an inline
 * dropzone, and the one hard rule enforced at this exact point — an
 * image with no Arabic alt text cannot be picked, not just flagged after
 * the fact (ground truth: "alt-text enforcement at the picker", never cut).
 */
@Component({
  selector: 'app-asset-picker',
  imports: [DialogComponent, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [open]="open()" [heading]="dict().admin.pickT" [wide]="true" (close)="close.emit()">
      <label class="drop" [class.over]="dragOver()" (dragover)="onDragOver($event)" (dragleave)="dragOver.set(false)" (drop)="onDrop($event)">
        <input type="file" [accept]="acceptAttr()" (change)="onFileInput($event)" />
        <b>{{ dict().admin.dropImg }}</b>
        <span class="fs-82">{{ dict().admin.dropHint }}</span>
      </label>
      @if (uploading()) {
        <p class="hint">{{ dict().admin.upload }}…</p>
      }
      <div class="mgrid mt-16">
        @for (asset of visibleAssets(); track asset.id) {
          <button type="button" class="masset" (click)="pick(asset)">
            <span class="kb">{{ asset.kind }}</span>
            @if (asset.kind === 'image' && !asset.altAr?.trim()) {
              <span class="noalt">alt</span>
            }
            <span class="pv">
              @if (asset.kind === 'image') {
                <app-img [publicId]="asset.publicId" [alt]="asset.altAr" />
              } @else {
                <span>PDF</span>
              }
            </span>
            <span class="mt">
              <b>{{ asset.originalName }}</b>
              <span>{{ kb(asset.sizeBytes) }}</span>
            </span>
          </button>
        }
      </div>
      <div class="row mt-18">
        <button type="button" class="btn btn-quiet sm" (click)="picked.emit(null)">{{ dict().admin.none }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="close.emit()">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AssetPickerComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lookup = inject(AssetLookupService);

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

  readonly visibleAssets = computed(() => {
    const filter = this.kindFilter();
    return filter ? this.lookup.assets().filter((a) => a.kind === filter) : this.lookup.assets();
  });

  readonly acceptAttr = computed(() => (this.kindFilter() === 'image' ? 'image/*' : this.kindFilter() === 'pdf' ? 'application/pdf' : 'image/*,application/pdf'));

  constructor() {
    this.lookup.ensureLoaded();
  }

  kb(bytes: number): string {
    return `${Math.round(bytes / 1024)} KB`;
  }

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
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.upload(file);
  }

  private upload(file: File): void {
    if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
      this.toast.show(this.dict().admin.svgReject, true);
      return;
    }
    this.uploading.set(true);
    this.api
      .upload<AdminMediaAsset>(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (asset) => {
          this.uploading.set(false);
          this.lookup.refresh();
          if (asset.kind === 'image' && !asset.altAr?.trim()) {
            this.toast.show(this.dict().admin.altReq, true);
            return;
          }
          this.picked.emit(asset.id);
        },
        error: (err: ApiError) => {
          this.uploading.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  pick(asset: AdminMediaAsset): void {
    if (asset.kind === 'image' && !asset.altAr?.trim()) {
      this.toast.show(this.dict().admin.altReq, true);
      return;
    }
    this.picked.emit(asset.id);
  }
}
