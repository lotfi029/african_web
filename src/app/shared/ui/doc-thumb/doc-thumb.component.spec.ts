import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DocThumbComponent } from './doc-thumb.component';

// Doc 46 C2: a document row shows its PDF's first page once it has one.
function render(asset: { publicId: string; kind: string; previewReady?: boolean } | null, version: number | null = null): HTMLElement {
  const fixture = TestBed.createComponent(DocThumbComponent);
  fixture.componentRef.setInput('asset', asset);
  fixture.componentRef.setInput('version', version);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('DocThumbComponent', () => {
  it('shows the preview for a PDF that has one', () => {
    const el = render({ publicId: 'p1', kind: 'pdf', previewReady: true });
    expect(el.querySelector('.doc-pv img')?.getAttribute('src')).toBe('/files/p1/card');
    expect(el.querySelector('.ic')).toBeNull();
  });

  it('keeps the document icon while the preview is not ready', () => {
    const el = render({ publicId: 'p1', kind: 'pdf', previewReady: false });
    expect(el.querySelector('.doc-pv')).toBeNull();
    expect(el.querySelector('.ic app-icon')).not.toBeNull();
  });

  it('adds the cache-busting version to the preview URL', () => {
    const el = render({ publicId: 'p1', kind: 'pdf', previewReady: true }, 42);
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/files/p1/card?v=42');
    expect(el.querySelector('img')?.getAttribute('srcset')).toContain('/files/p1/thumb?v=42 400w');
  });
});
