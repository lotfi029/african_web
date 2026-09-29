import { ChangeDetectionStrategy, Component, HostListener, computed, inject, input, model, output } from '@angular/core';
import { LocaleService, dirFor } from '../../core/locale.service';
import { DialogComponent } from '../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import type { BeneficiaryAttachment } from '../../core/api-types.public';

/**
 * Which way an arrow key moves the lightbox: +1 next, -1 previous, 0 not an
 * arrow. In RTL the reading direction runs right to left, so ← is *next*
 * (docs/42 §5.3).
 */
export function arrowStep(key: string, dir: 'rtl' | 'ltr'): -1 | 0 | 1 {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return 0;
  const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  return key === forward ? 1 : -1;
}

/** Same rule for a horizontal swipe of `dx` pixels (finger moving left is
 * negative): a swipe toward the start of the line moves forward. */
export function swipeStep(dx: number, dir: 'rtl' | 'ltr', threshold = 40): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold) return 0;
  const towardStart = dir === 'rtl' ? dx > 0 : dx < 0;
  return towardStart ? 1 : -1;
}

/**
 * docs/42 §5.3 — the post page's image lightbox, on `app-dialog` (`wide`,
 * so a bottom sheet on phones), which already traps focus and hands it
 * back to the thumbnail that opened it on close. ‹ › buttons are 44px;
 * arrow keys respect RTL; pointer swipes too. Wraps around at both ends.
 */
@Component({
  selector: 'app-bn-lightbox',
  imports: [DialogComponent, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [open]="open()" [wide]="true" [heading]="heading()" (close)="close.emit()">
      @if (current(); as att) {
        <div class="bn-lb" (pointerdown)="onDown($event)" (pointerup)="onUp($event)">
          <div class="bn-lb-img">
            <app-img [publicId]="att.asset.publicId" [alt]="att.asset.alt ?? att.caption ?? ''" [width]="att.asset.widthPx" [height]="att.asset.heightPx" sizes="100vw" />
          </div>
          <div class="bn-lb-bar">
            <button type="button" class="bn-lb-btn" [attr.aria-label]="dict().bn.lbPrev" (click)="step(-1)" [disabled]="images().length < 2"><app-icon class="ico bn-lb-prev" name="chevron" /></button>
            <span class="bn-lb-cap">
              @if (att.caption) {
                <span>{{ att.caption }}</span>
              }
              <span class="bn-lb-n" aria-live="polite">{{ counter() }}</span>
            </span>
            <button type="button" class="bn-lb-btn" [attr.aria-label]="dict().bn.lbNext" (click)="step(1)" [disabled]="images().length < 2"><app-icon class="ico bn-lb-next" name="chevron" /></button>
          </div>
        </div>
      }
    </app-dialog>
  `,
})
export class ImageLightboxComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly dict = this.localeSvc.dict;

  readonly images = input.required<BeneficiaryAttachment[]>();
  readonly open = input(false);
  readonly index = model(0);
  readonly close = output<void>();

  readonly current = computed(() => this.images()[this.index()] ?? null);
  readonly counter = computed(() =>
    this.dict()
      .bn.imageOf.replace('{i}', String(this.index() + 1))
      .replace('{n}', String(this.images().length)),
  );
  readonly heading = computed(() => this.current()?.caption || this.dict().bn.images);
  private downX: number | null = null;

  step(delta: -1 | 0 | 1): void {
    const n = this.images().length;
    if (!delta || n < 2) return;
    this.index.set((this.index() + delta + n) % n);
  }

  // On the document, not the image: focus sits on the dialog box itself
  // (app-dialog focuses it on open), which is an ancestor of this markup.
  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (!this.open()) return;
    const delta = arrowStep(event.key, dirFor(this.localeSvc.locale()));
    if (!delta) return;
    event.preventDefault();
    this.step(delta);
  }

  onDown(event: PointerEvent): void {
    this.downX = event.clientX;
  }

  onUp(event: PointerEvent): void {
    if (this.downX === null) return;
    const dx = event.clientX - this.downX;
    this.downX = null;
    this.step(swipeStep(dx, dirFor(this.localeSvc.locale())));
  }
}
