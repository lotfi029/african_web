import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminMediaAsset } from '../../../core/api-types.admin';
import { LocaleService } from '../../../core/locale.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { AssetLookupService } from './asset-lookup.service';

/** Width of the rendered first page, in pixels (doc 46 C3). */
export const PREVIEW_WIDTH = 1200;
/** Copied from node_modules by angular.json's assets, so all of it is 'self'. */
const PDFJS_BASE = '/pdfjs/';

/**
 * Doc 46 C3 / decision 1: a PDF's preview is rendered in the editor's
 * browser — page 1 at 1200px wide, as a PNG — and uploaded with
 * `PUT admin/media/:id/preview`; the API only runs its image pipeline on it.
 *
 * pdf.js is imported only inside `render()`, which runs from upload and
 * click handlers in the browser: it becomes its own lazy chunk, never part
 * of the public bundle, and never runs during SSR.
 */
@Injectable({ providedIn: 'root' })
export class PdfPreviewService {
  private readonly api = inject(AdminApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly toast = inject(ToastService);
  private readonly localeSvc = inject(LocaleService);
  private readonly lookup = inject(AssetLookupService);

  /**
   * asset id → `?v=` for its preview. The API caches a PDF's preview for an
   * hour under an unchanged URL, so a preview made in this session is shown
   * with a fresh version and the editor sees the new one at once.
   */
  private readonly versions = signal<Readonly<Record<string, number>>>({});

  versionFor(assetId: string): number | null {
    return this.versions()[assetId] ?? null;
  }

  /** Renders page 1 of a PDF (a picked File, or a same-origin URL) to a PNG. */
  async render(source: Blob | string): Promise<Blob> {
    if (!this.isBrowser) throw new Error('PDF previews are rendered in the browser only');
    // The legacy build, not the default one: pdf.js 6 calls
    // Map.prototype.getOrInsertComputed, which current Chrome, Safari and
    // Firefox releases don't all ship yet — rendering threw and no preview was
    // ever made. The legacy build carries the polyfills (its worker too:
    // angular.json copies it from legacy/build).
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.mjs`;
    const task = pdfjs.getDocument({
      ...(typeof source === 'string' ? { url: source } : { data: new Uint8Array(await source.arrayBuffer()) }),
      cMapUrl: `${PDFJS_BASE}cmaps/`,
      standardFontDataUrl: `${PDFJS_BASE}standard_fonts/`,
    });
    try {
      const doc = await task.promise;
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: PREVIEW_WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob returned nothing'))), 'image/png'),
      );
    } finally {
      await task.destroy();
    }
  }

  /**
   * Renders and uploads a PDF asset's preview. `file` is the PDF the editor
   * just picked; without it the stored original is fetched from /files.
   */
  async create(asset: Pick<AdminMediaAsset, 'id' | 'publicId'>, file?: Blob): Promise<AdminMediaAsset> {
    const png = await this.render(file ?? `/files/${asset.publicId}?inline=1`);
    const updated = await firstValueFrom(this.api.uploadPreview<AdminMediaAsset>(asset.id, png));
    this.versions.update((v) => ({ ...v, [asset.id]: Date.now() }));
    return updated;
  }

  /**
   * After a PDF upload succeeded (media library, asset picker): makes its
   * preview in the background. A failure is a toast; the upload itself
   * still counts.
   */
  afterUpload(asset: AdminMediaAsset, file: Blob): void {
    if (asset.kind !== 'pdf' || !this.isBrowser) return;
    this.create(asset, file).then(
      () => this.lookup.refresh(),
      () => this.toast.show(this.localeSvc.dict().admin.media46.previewFailed, true),
    );
  }
}
