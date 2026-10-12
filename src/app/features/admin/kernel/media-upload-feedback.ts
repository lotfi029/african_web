import type { ApiError } from '../../../core/interceptors/error.interceptor';

/** The API's own caps (media.service.ts MAX_IMAGE_BYTES / MAX_PDF_BYTES). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

interface UploadDict {
  tooBig: string;
  tooManyPx: string;
  badType: string;
  dropHint: string;
}

/**
 * A file the API would refuse for its size, checked before it is sent — so
 * the editor isn't made to wait for the whole upload to hear "too big".
 */
export function oversizeMessage(file: File, d: UploadDict): string | null {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  return file.size > (isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES) ? `${d.tooBig} ${d.dropHint}` : null;
}

/**
 * The API answers a size or type rejection with VALIDATION_FAILED, whose
 * generic «يرجى مراجعة البيانات المدخلة» says nothing about the file. Its
 * problem+json title does, so map that to the specific message.
 */
export function uploadErrorMessage(err: ApiError, d: UploadDict, fallback: string): string {
  const title = typeof err.error === 'object' && err.error ? String((err.error as { title?: unknown }).title ?? '') : '';
  // AFRICA-PERF-1.1: the pixel cap (24 MP) is about dimensions, not bytes — «up to 5 MB» would mislead.
  if (/megapixel/i.test(title)) return d.tooManyPx;
  if (err.status === 413 || /exceeds|limit|pixels/i.test(title)) return `${d.tooBig} ${d.dropHint}`;
  if (/unsupported file type/i.test(title)) return d.badType;
  return err.uiMessage ?? fallback;
}

/**
 * The API deduplicates by checksum: re-uploading bytes it already holds
 * returns that asset (200) and adds nothing. Telling the two apart lets the
 * screen say so, instead of a «تم الحفظ» with no new card.
 */
export function wasAlreadyInLibrary(assetId: string, knownIds: readonly string[], status?: number): boolean {
  return status !== undefined ? status === 200 : knownIds.includes(assetId);
}
