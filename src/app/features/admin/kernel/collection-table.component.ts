import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { swapSortOrder, type ColumnDef, type KernelRow, type ThumbnailDef } from './collection-config';

/**
 * The generic list view every B4 screen's config drives (plan B3): a real
 * `<table>` at >=760px, `.rows` stacked cards below it — the responsive
 * decision made once, here, per the plan (never deferred to B9, which can
 * only find the problem, not fix it cheaply). Owns delete-confirm
 * (reusing the same `DialogComponent` every public-site modal uses),
 * publish-toggle, and reorder — all three hit the API directly and emit
 * `changed` so the parent screen re-fetches, rather than each of B4's
 * ~18 screens re-implementing the same three calls.
 *
 * `rows` is exactly the sibling subset reorder should scope to (plan
 * B3's gotcha: "never the whole collection at once") — a screen showing
 * members-by-body or about-items-by-kind passes only that subset's rows;
 * `swapSortOrder` renumbers only within what it's given.
 */
@Component({
  selector: 'app-collection-table',
  imports: [DialogComponent, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tblw">
      <table class="tbl">
        <thead>
          <tr>
            @if (thumbnail()) {
              <th class="col-thumb"></th>
            }
            @for (col of columns(); track col.label) {
              <th>{{ col.label }}</th>
            }
            @if (publishable()) {
              <th></th>
            }
            <th class="col-actions"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id; let i = $index) {
            <tr>
              @if (thumbnail(); as thumb) {
                <td>
                  <span class="th">
                    <app-img [publicId]="thumb.publicId(row)" [alt]="thumb.alt(row)" />
                  </span>
                </td>
              }
              @for (col of columns(); track col.label) {
                <td [class.mono]="col.mono">
                  {{ col.value(row) }}
                  @if (col.isPrimary && col.secondary?.(row); as secondary) {
                    <br />
                    <span class="fs-80 muted">{{ secondary }}</span>
                  }
                </td>
              }
              @if (publishable()) {
                <td>
                  <button type="button" class="pill" [class.ok]="row.isPublished" [class.draft]="!row.isPublished" (click)="togglePublish(row)">
                    {{ row.isPublished ? dict().admin.pub : dict().admin.draft }}
                  </button>
                </td>
              }
              <td>
                <div class="acts">
                  @if (sortable()) {
                    <button type="button" class="btn btn-quiet xs" [disabled]="i === 0" (click)="move(row, -1)" [attr.aria-label]="dict().admin.moveUp">↑</button>
                    <button type="button" class="btn btn-quiet xs" [disabled]="i === rows().length - 1" (click)="move(row, 1)" [attr.aria-label]="dict().admin.moveDown">↓</button>
                  }
                  <button type="button" class="btn btn-quiet xs" (click)="edit.emit(row)">{{ dict().admin.edit }}</button>
                  <button type="button" class="btn btn-danger xs" (click)="askDelete(row)">{{ dict().admin.del }}</button>
                </div>
              </td>
            </tr>
          }
          @if (!rows().length) {
            <tr>
              <td [attr.colspan]="columns().length + 2" class="td-empty">{{ dict().admin.nothing }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    <div class="rows">
      @for (row of rows(); track row.id; let i = $index) {
        <div class="row-card">
          <div class="rc-head">
            <span class="rc-title">
              {{ primaryValue(row) }}
              @if (primarySecondary(row); as secondary) {
                <br />
                <span class="fs-80 muted">{{ secondary }}</span>
              }
            </span>
            @if (publishable()) {
              <button type="button" class="pill" [class.ok]="row.isPublished" [class.draft]="!row.isPublished" (click)="togglePublish(row)">
                {{ row.isPublished ? dict().admin.pub : dict().admin.draft }}
              </button>
            }
          </div>
          @for (col of secondaryColumns(); track col.label) {
            <div class="rc-field">
              <span class="rc-label">{{ col.label }}:</span>
              <span class="rc-value" [class.mono]="col.mono">{{ col.value(row) }}</span>
            </div>
          }
          <div class="rc-foot">
            @if (sortable()) {
              <div class="rc-move">
                <button type="button" class="btn btn-quiet xs" [disabled]="i === 0" (click)="move(row, -1)" [attr.aria-label]="dict().admin.moveUp">↑</button>
                <button type="button" class="btn btn-quiet xs" [disabled]="i === rows().length - 1" (click)="move(row, 1)" [attr.aria-label]="dict().admin.moveDown">↓</button>
              </div>
            }
            <div class="acts">
              <button type="button" class="btn btn-quiet xs" (click)="edit.emit(row)">{{ dict().admin.edit }}</button>
              <button type="button" class="btn btn-danger xs" (click)="askDelete(row)">{{ dict().admin.del }}</button>
            </div>
          </div>
        </div>
      }
      @if (!rows().length) {
        <p class="muted">{{ dict().admin.nothing }}</p>
      }
    </div>

    <app-dialog [open]="confirmTarget() !== null" [heading]="dict().admin.confirmT" (close)="confirmTarget.set(null)">
      <p>{{ dict().admin.confirmP }}</p>
      @if (confirmTarget(); as target) {
        <p class="mt-10 fw-600">{{ primaryValue(target) }}</p>
      }
      <div class="row mt-18">
        <button type="button" class="btn btn-danger sm" (click)="confirmDelete()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="confirmTarget.set(null)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class CollectionTableComponent<T extends KernelRow> {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;

  readonly collection = input.required<string>();
  readonly rows = input.required<T[]>();
  readonly columns = input.required<ColumnDef<T>[]>();
  readonly sortable = input(false);
  readonly publishable = input(false);
  /** Plan P5, screenshot 12 — audios/videos/podcasts/images pass this;
   * every other screen omits it and the column doesn't render. */
  readonly thumbnail = input<ThumbnailDef<T> | null>(null);

  readonly edit = output<T>();
  readonly changed = output<void>();

  readonly confirmTarget = signal<T | null>(null);

  secondaryColumns(): ColumnDef<T>[] {
    return this.columns().filter((c) => !c.isPrimary);
  }

  primaryValue(row: T): string {
    const primary = this.columns().find((c) => c.isPrimary);
    return primary ? primary.value(row) : row.id;
  }

  primarySecondary(row: T): string | null | undefined {
    return this.columns().find((c) => c.isPrimary)?.secondary?.(row);
  }

  togglePublish(row: T): void {
    this.api
      .publish(this.collection(), row.id, !row.isPublished)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.changed.emit(),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  move(row: T, dir: -1 | 1): void {
    const items = swapSortOrder(this.rows(), row.id, dir);
    if (!items) return;
    this.api
      .reorder(this.collection(), items)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.changed.emit(),
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  askDelete(row: T): void {
    this.confirmTarget.set(row);
  }

  confirmDelete(): void {
    const target = this.confirmTarget();
    if (!target) return;
    this.api
      .remove(this.collection(), target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.confirmTarget.set(null);
          this.toast.show(this.dict().admin.deleted);
          this.changed.emit();
        },
        error: (err: ApiError) => {
          this.confirmTarget.set(null);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
