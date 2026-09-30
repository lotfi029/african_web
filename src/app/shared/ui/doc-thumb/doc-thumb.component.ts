import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ImgComponent } from '../img/img.component';
import { IconComponent } from '../icon/icon.component';

/**
 * Doc 46 C2: a document row's leading visual — the PDF's first-page preview
 * (48×64 portrait, `contain` on a white page) once the API has one
 * (`previewReady`), else the document icon as before. Renders as
 * `display: contents` (components.css) so its box is the row's grid item.
 */
@Component({
  selector: 'app-doc-thumb',
  imports: [ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (asset()?.previewReady && asset()!.kind === 'pdf') {
      <span class="doc-pv"><app-img [publicId]="asset()!.publicId" alt="" sizes="48px" kind="pdf" [version]="version()" /></span>
    } @else {
      <span class="ic"><app-icon name="doc" /></span>
    }
  `,
})
export class DocThumbComponent {
  readonly asset = input<{ publicId: string; kind: string; previewReady?: boolean } | null | undefined>(null);
  readonly version = input<string | number | null>(null);
}
