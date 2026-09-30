import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { messageFor } from '../../../core/error-messages';
import { formatBytes } from '../../../core/format';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminBeneficiaryAttachment } from '../../../core/api-types.admin';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { AssetPickerComponent } from '../kernel/asset-picker.component';
import { swapSortOrder } from '../kernel/collection-config';
import { AdminOverviewStore } from '../admin-overview.store';

/** docs/42 §5.5 — the API's per-post cap (MAX_ATTACHMENTS_PER_POST). */
export const MAX_ATTACHMENTS = 20;

/**
 * docs/42 §5.5 — a Beneficiaries post's images and PDFs, inside the editor
 * dialog (projected into inline-editor's `[adm-editor-extra]` slot, so the
 * picker and confirm dialogs below are nested in the editor's own dialog —
 * the kernel's rule for nested dialogs).
 *
 * No new service: AdminApiService's collection calls work on the
 * sub-resource path `beneficiaries/<postId>/attachments` — list, create
 * (appended at the end), PATCH a caption, POST /reorder (a bare array, like
 * the kernel), DELETE (the row only; the file stays in the media library).
 * Admin responses aren't locale-collapsed, so captions come as Ar/En.
 */
@Component({
  selector: 'app-adm-attachments',
  imports: [DialogComponent, ImgComponent, AssetPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './attachments-panel.component.css',
  template: `
    <section class="adm-att" [attr.aria-label]="dict().admin.attT">
      <div class="adm-att-h">
        <h4>{{ dict().admin.attT }}</h4>
        @if (postId()) {
          <span class="adm-att-n" [class.full]="full()">{{ rows().length }} / {{ max }}</span>
        }
      </div>
      @if (!postId()) {
        <p class="adm-att-note">{{ dict().admin.attSaveFirst }}</p>
      } @else {
        @if (rows().length) {
          <ol class="adm-att-list">
            @for (row of rows(); track row.id; let i = $index; let last = $last) {
              <li class="adm-att-row">
                <span class="adm-att-pv">
                  @if (row.asset.kind === 'image') {
                    <app-img [publicId]="row.asset.publicId" [alt]="row.asset.altAr" />
                  } @else {
                    <span class="adm-att-pdf">PDF</span>
                  }
                </span>
                <span class="adm-att-info">
                  <b dir="auto">{{ row.asset.originalName }}</b>
                  <span class="adm-att-meta">{{ row.asset.kind === 'image' ? dict().bn.images : 'PDF' }} · {{ size(row) }}</span>
                  <span class="adm-att-caps">
                    <label>
                      <span>{{ dict().admin.attCapAr }}</span>
                      <input type="text" [value]="row.captionAr ?? ''" (blur)="saveCaption(row, 'captionAr', $any($event.target).value)" (keydown.enter)="$any($event.target).blur(); $event.preventDefault()" />
                    </label>
                    <label>
                      <span>{{ dict().admin.attCapEn }}</span>
                      <input type="text" dir="ltr" [value]="row.captionEn ?? ''" (blur)="saveCaption(row, 'captionEn', $any($event.target).value)" (keydown.enter)="$any($event.target).blur(); $event.preventDefault()" />
                    </label>
                  </span>
                </span>
                <span class="adm-att-acts">
                  <button type="button" class="btn btn-quiet xs" [disabled]="busy() || i === 0" (click)="move(row, -1)" [attr.aria-label]="dict().admin.moveUp">↑</button>
                  <button type="button" class="btn btn-quiet xs" [disabled]="busy() || last" (click)="move(row, 1)" [attr.aria-label]="dict().admin.moveDown">↓</button>
                  <button type="button" class="btn btn-danger xs" [disabled]="busy()" (click)="removeTarget.set(row)">{{ dict().admin.del }}</button>
                </span>
              </li>
            }
          </ol>
        } @else if (loaded()) {
          <p class="adm-att-note">{{ dict().admin.attEmpty }}</p>
        }
        <button type="button" class="btn btn-quiet sm" [disabled]="full() || busy()" (click)="pickerOpen.set(true)">+ {{ dict().admin.attAdd }}</button>
      }
    </section>

    <app-asset-picker [open]="pickerOpen()" (close)="pickerOpen.set(false)" (picked)="attach($event)" />
    <app-dialog [open]="removeTarget() !== null" [heading]="dict().admin.attRemoveT" (close)="removeTarget.set(null)">
      <p>{{ dict().admin.attRemoveP }}</p>
      <div class="row mt-10">
        <button type="button" class="btn btn-danger sm" (click)="confirmRemove()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="removeTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AttachmentsPanelComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly overview = inject(AdminOverviewStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly max = MAX_ATTACHMENTS;

  /** null until the post has been saved once. */
  readonly postId = input<string | null>(null);

  readonly rows = signal<AdminBeneficiaryAttachment[]>([]);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  readonly pickerOpen = signal(false);
  readonly removeTarget = signal<AdminBeneficiaryAttachment | null>(null);
  readonly full = computed(() => this.rows().length >= MAX_ATTACHMENTS);

  constructor() {
    effect(() => {
      const id = this.postId();
      untracked(() => {
        this.rows.set([]);
        this.loaded.set(false);
        if (id) this.load();
      });
    });
  }

  private get path(): string {
    return `beneficiaries/${this.postId()}/attachments`;
  }

  load(): void {
    this.api
      .list<AdminBeneficiaryAttachment[]>(this.path)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.loaded.set(true);
        },
        error: (err: ApiError) => this.fail(err),
      });
  }

  attach(assetId: string | null): void {
    this.pickerOpen.set(false);
    if (!assetId || this.full()) return;
    this.run(this.api.create<AdminBeneficiaryAttachment>(this.path, { assetId }), () => this.load());
  }

  saveCaption(row: AdminBeneficiaryAttachment, field: 'captionAr' | 'captionEn', value: string): void {
    const next = value.trim() || null;
    if (next === (row[field] ?? null)) return;
    this.run(this.api.update<AdminBeneficiaryAttachment>(this.path, row.id, { [field]: next }), () => {
      this.rows.update((rows) => rows.map((r) => (r.id === row.id ? { ...r, [field]: next } : r)));
    });
  }

  move(row: AdminBeneficiaryAttachment, dir: -1 | 1): void {
    const items = swapSortOrder(this.rows(), row.id, dir);
    if (!items) return;
    this.run(this.api.reorder(this.path, items), () => this.load());
  }

  confirmRemove(): void {
    const row = this.removeTarget();
    this.removeTarget.set(null);
    if (!row) return;
    this.run(this.api.remove(this.path, row.id), () => this.load());
  }

  size(row: AdminBeneficiaryAttachment): string {
    return formatBytes(row.asset.sizeBytes);
  }

  private run<T>(req: Observable<T>, done: () => void): void {
    this.busy.set(true);
    req.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        done();
        // Attachments count toward what the post shows, and a publish rule
        // depends on them — refresh the shared overview counts too.
        this.overview.refresh();
      },
      error: (err: ApiError) => {
        this.busy.set(false);
        this.fail(err);
      },
    });
  }

  private fail(err: ApiError): void {
    this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
  }
}
