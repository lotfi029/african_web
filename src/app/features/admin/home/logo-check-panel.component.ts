import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminMediaAsset, LogoCheck, LogoReport } from '../../../core/api-types.admin';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';

/**
 * Library & partners redesign — the partner form's logo check. For the logo
 * the editor picked, it shows the API's checks (GET admin/media/:id/logo-check:
 * format, size, dimensions, shape, background, margin, photo-or-logo,
 * readability), one-click fixes (POST …/logo-fix makes a fixed copy and the
 * form switches to it), and the logo as it will sit on the landing page, a
 * partners-page card, the profile and in dark mode.
 *
 * `blocked` tells the form whether a hard rule fails; the API enforces the
 * same rules on save, this only says so before the editor presses Save.
 */
@Component({
  selector: 'app-logo-check-panel',
  imports: [ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .lc { border: 1px solid var(--line); border-radius: 14px; padding: 14px; display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
    @media (min-width: 720px) { .lc { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
    h4 { margin: 0 0 8px; font-size: 0.92rem; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    li { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border-radius: 10px; font-size: 0.85rem; }
    li .ic { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 0.75rem; flex: none; margin-top: 1px; }
    li b { display: block; }
    li small { color: var(--text-2); }
    li.ok { background: var(--ok-bg); } li.ok .ic { background: var(--ok-fg); } li.ok b { color: var(--ok-fg); }
    li.warn { background: var(--warn-bg); } li.warn .ic { background: var(--warn-fg); } li.warn b { color: var(--warn-fg); }
    li.fail { background: var(--danger-bg); } li.fail .ic { background: var(--danger-fg); } li.fail b { color: var(--danger-fg); }
    .fixes { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .sum { margin: 0 0 8px; font-size: 0.85rem; font-weight: 600; }
    .sum.ok { color: var(--ok-fg); } .sum.fail { color: var(--danger-fg); }
    .pv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    figure { margin: 0; display: flex; flex-direction: column; gap: 4px; }
    figcaption { font-size: 0.75rem; color: var(--muted); }
    .plate { display: grid; place-items: center; overflow: hidden; border-radius: 12px; }
    .plate app-img, .plate img { display: block; width: 100%; height: 100%; object-fit: contain; }
    .p-home { aspect-ratio: 13 / 9; background: var(--logo-plate); border: 1px solid var(--line-2); padding: 12% 10%; }
    .p-card { aspect-ratio: 16 / 9; background: var(--surface-2); padding: 10px; }
    .p-card .chip { width: 100%; height: 100%; background: #fff; border-radius: 8px; padding: 8% 10%; box-sizing: border-box; }
    .p-profile { width: 96px; height: 96px; background: #fff; border: 1px solid var(--line-2); padding: 8px; justify-self: start; }
    .p-dark { aspect-ratio: 16 / 9; background: #0e1716; padding: 10px; }
    .p-dark .chip { width: 100%; height: 100%; background: #f2efe7; border-radius: 8px; padding: 8% 10%; box-sizing: border-box; }
    .muted { color: var(--muted); font-size: 0.85rem; margin: 0; }
  `,
  template: `
    @if (assetId()) {
      <section class="lc" [attr.aria-label]="t().t" aria-live="polite">
        <div>
          <h4>{{ t().t }}</h4>
          @if (loading()) {
            <p class="muted">{{ t().checking }}</p>
          } @else if (failed()) {
            <p class="muted">{{ t().failed }}</p>
          } @else if (report(); as r) {
            <p class="sum" [class.ok]="r.canSave" [class.fail]="!r.canSave">{{ r.canSave ? t().canSave : t().mustFix }}</p>
            <ul role="list">
              @for (c of r.checks; track c.key) {
                <li [class]="c.status">
                  <span class="ic" aria-hidden="true">{{ c.status === 'ok' ? '✓' : c.status === 'warn' ? '!' : '×' }}</span>
                  <span><b>{{ label(c) }}</b><small>{{ detail(c) }}</small></span>
                </li>
              }
            </ul>
            @if (r.fixes.removeBackground || r.fixes.trim) {
              <div class="fixes">
                @if (r.fixes.removeBackground && r.fixes.trim) {
                  <button type="button" class="btn btn-primary sm" [disabled]="fixing()" (click)="fix(true, true)">{{ fixing() ? t().fixing : t().fixBoth }}</button>
                }
                @if (r.fixes.removeBackground) {
                  <button type="button" class="btn btn-ghost sm" [disabled]="fixing()" (click)="fix(true, false)">{{ t().fixBg }}</button>
                }
                @if (r.fixes.trim) {
                  <button type="button" class="btn btn-ghost sm" [disabled]="fixing()" (click)="fix(false, true)">{{ t().fixTrim }}</button>
                }
              </div>
            }
          }
        </div>
        @if (asset(); as a) {
          <div>
            <h4>{{ t().previews }}</h4>
            <div class="pv">
              <figure><div class="plate p-home"><app-img [publicId]="a.publicId" [alt]="a.altAr ?? ''" sizes="200px" kind="logo" /></div><figcaption>{{ t().pvHome }}</figcaption></figure>
              <figure><div class="plate p-card"><div class="chip plate"><app-img [publicId]="a.publicId" alt="" sizes="160px" kind="logo" /></div></div><figcaption>{{ t().pvCard }}</figcaption></figure>
              <figure><div class="plate p-profile"><app-img [publicId]="a.publicId" alt="" sizes="96px" kind="logo" /></div><figcaption>{{ t().pvProfile }}</figcaption></figure>
              <figure><div class="plate p-dark"><div class="chip plate"><app-img [publicId]="a.publicId" alt="" sizes="160px" kind="logo" /></div></div><figcaption>{{ t().pvDark }}</figcaption></figure>
            </div>
          </div>
        }
      </section>
    }
  `,
})
export class LogoCheckPanelComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly assets = inject(AssetLookupService);
  private readonly destroyRef = inject(DestroyRef);

  readonly assetId = input<string | null>(null);
  /** A fixed copy was made: the form should use this asset id. */
  readonly fixed = output<string>();
  /** Whether a hard rule fails for the current logo (null while unknown). */
  readonly blocked = output<boolean>();

  readonly t = computed(() => this.localeSvc.dict().admin.logo);
  readonly report = signal<LogoReport | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly fixing = signal(false);
  readonly asset = computed<AdminMediaAsset | null>(() => this.assets.byId(this.assetId()) ?? null);
  private seq = 0;

  constructor() {
    this.assets.ensureLoaded();
    effect(() => {
      const id = this.assetId();
      untracked(() => this.check(id));
    });
  }

  private check(id: string | null): void {
    const seq = ++this.seq;
    this.report.set(null);
    this.failed.set(false);
    if (!id) {
      this.blocked.emit(false);
      return;
    }
    this.loading.set(true);
    this.api
      .raw<LogoReport>('get', `/media/${id}/logo-check`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          if (seq !== this.seq) return;
          this.loading.set(false);
          this.report.set(r);
          this.blocked.emit(!r.canSave);
        },
        error: () => {
          if (seq !== this.seq) return;
          this.loading.set(false);
          this.failed.set(true);
          // Unknown is not blocked: the API checks again on save.
          this.blocked.emit(false);
        },
      });
  }

  fix(removeBackground: boolean, trim: boolean): void {
    const id = this.assetId();
    if (!id || this.fixing()) return;
    this.fixing.set(true);
    this.api
      .raw<{ asset: { id: string }; report: LogoReport }>('post', `/media/${id}/logo-fix`, { removeBackground, trim })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.fixing.set(false);
          this.assets.refresh();
          this.toast.show(this.t().fixed);
          this.fixed.emit(res.asset.id);
        },
        error: (err: ApiError) => {
          this.fixing.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  label(c: LogoCheck): string {
    return this.t()[c.key];
  }

  detail(c: LogoCheck): string {
    const t = this.t();
    const v = c.values;
    switch (c.key) {
      case 'format':
        return c.status === 'ok' ? t.formatOk : t.formatWarn;
      case 'size':
        return t.sizeHint.replace('{kb}', String(Math.round(Number(v['bytes'] ?? 0) / 1024)));
      case 'dimensions':
        return t.dimensionsHint.replace('{w}', String(v['width'])).replace('{h}', String(v['height']));
      case 'ratio':
        return t.ratioHint.replace('{r}', String(v['ratio']));
      case 'background':
        return c.status === 'ok' ? t.bgOk : t.bgWarn.replace('{c}', String(v['color'] ?? ''));
      case 'margin':
        return t.marginHint.replace('{p}', String(v['percent']));
      case 'photo':
        return c.status === 'ok' ? t.photoOk : t.photoWarn;
      case 'contrast':
        return c.status === 'ok' ? t.contrastOk : t.contrastWarn;
    }
  }
}
