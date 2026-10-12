import { HttpErrorResponse } from '@angular/common/http';
import { MAX_IMAGE_BYTES, MAX_PDF_BYTES, oversizeMessage, uploadErrorMessage, wasAlreadyInLibrary } from './media-upload-feedback';

const d = { tooBig: 'TOO_BIG', tooManyPx: 'TOO_MANY_PX', badType: 'BAD_TYPE', dropHint: 'HINT' };
const file = (size: number, name: string, type: string) => new File([new Uint8Array(size)], name, { type });
const err = (status: number, title: string, uiMessage = 'GENERIC') => Object.assign(new HttpErrorResponse({ status, error: { title } }), { uiMessage });

describe('media-upload-feedback', () => {
  it('rejects an oversize image or PDF before upload, and passes files at the limit', () => {
    expect(oversizeMessage(file(MAX_IMAGE_BYTES + 1, 'a.jpg', 'image/jpeg'), d)).toBe('TOO_BIG HINT');
    expect(oversizeMessage(file(MAX_IMAGE_BYTES, 'a.jpg', 'image/jpeg'), d)).toBeNull();
    expect(oversizeMessage(file(MAX_IMAGE_BYTES + 1, 'a.pdf', 'application/pdf'), d)).toBeNull();
    expect(oversizeMessage(file(MAX_PDF_BYTES + 1, 'a.pdf', ''), d)).toBe('TOO_BIG HINT');
  });

  it('maps the API size and type rejections to specific messages', () => {
    expect(uploadErrorMessage(err(400, 'File exceeds the 5 MB limit for images'), d, 'F')).toBe('TOO_BIG HINT');
    expect(uploadErrorMessage(err(422, 'Image dimensions exceed the 65535px limit per side'), d, 'F')).toBe('TOO_BIG HINT');
    expect(uploadErrorMessage(err(413, ''), d, 'F')).toBe('TOO_BIG HINT');
    expect(uploadErrorMessage(err(400, 'Unsupported file type'), d, 'F')).toBe('BAD_TYPE');
    expect(uploadErrorMessage(err(500, 'Internal'), d, 'F')).toBe('GENERIC');
    expect(uploadErrorMessage(err(422, 'Image is too large to process (over the 24-megapixel limit) — please downscale it and try again.'), d, 'F')).toBe('TOO_MANY_PX');
    expect(uploadErrorMessage(err(503, 'Image processing is busy, try again in a moment', 'BUSY'), d, 'F')).toBe('BUSY');
  });

  it('recognises a deduplicated upload by status or by a known id', () => {
    expect(wasAlreadyInLibrary('5', [], 200)).toBe(true);
    expect(wasAlreadyInLibrary('5', ['5'], undefined)).toBe(true);
    expect(wasAlreadyInLibrary('9', ['5'], 201)).toBe(false);
    expect(wasAlreadyInLibrary('5', ['5'], 201)).toBe(false);
  });
});
