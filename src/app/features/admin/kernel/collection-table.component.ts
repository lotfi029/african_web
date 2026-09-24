import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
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
  styleUrl: './collection-table.component.css',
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
                  <button
                    type="button"
                    role="switch"
                    class="adm-switch"
                    [attr.aria-checked]="row.isPublished"
                    [disabled]="busy().has(row.id)"
                    (click)="togglePublish(row)"
                  >
                    <span class="adm-switch-track"><span class="adm-switch-thumb"></span></span>
                    <span class="adm-switch-label">{{ row.isPublished ? dict().admin.pub : dict().admin.draft }}</span>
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
              <button
                type="button"
                role="switch"
                class="adm-switch"
                [attr.aria-checked]="row.isPublished"
                [disabled]="busy().has(row.id)"
                (click)="togglePublish(row)"
              >
                <span class="adm-switch-track"><span class="adm-switch-thumb"></span></span>
                <span class="adm-switch-label">{{ row.isPublished ? dict().admin.pub : dict().admin.draft }}</span>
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
  /** Rows with a publish toggle in flight — disables the switch and blocks a second click while its own request is pending. */
  readonly busy = signal<ReadonlySet<string>>(new Set());
  /** Set once this instance is destroyed (a screen change while an undo toast is still up) -- guards `undoPublish`'s own callback from touching this component's state afterwards. See the constructor. */
  private destroyed = false;

  constructor() {
    // B2: the toast action closes over this component (`undoPublish`
    // below) -- once this table is gone (navigated away from), that
    // action can no longer do anything meaningful for this screen.
    // `toast.clearAction()` here only removes the now-dead button from
    // view; it does NOT cancel `undoPublish`'s own in-flight request if
    // the visitor already clicked it (see that method's own comment for
    // why that request must still reach the server).
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.toast.clearAction();
    });
  }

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

  private setBusy(id: string, isBusy: boolean): void {
    this.busy.update((current) => {
      const next = new Set(current);
      if (isBusy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  // B2 (docs/39 P1 item 6): the switch used to publish/unpublish on a
  // single click with no confirmation and no way back -- `next` is
  // captured before the request so the toast's undo action always reverts
  // to the value the row actually had, not whatever `row.isPublished`
  // reads by the time someone clicks "تراجع" (the parent screen may have
  // re-fetched and given this component a fresh `row` object by then).
  togglePublish(row: T): void {
    if (this.busy().has(row.id)) return;
    // `next` alone decides both directions: `!next` is `row.isPublished`
    // boolean-coerced, which is what the undo action below needs to send
    // back -- `KernelRow.isPublished` is `boolean | undefined` on the
    // wire, and `api.publish` takes a real `boolean`.
    const next = !row.isPublished;
    this.setBusy(row.id, true);
    this.api
      .publish(this.collection(), row.id, next)
      .pipe(
        finalize(() => this.setBusy(row.id, false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.changed.emit();
          this.toast.show(next ? this.dict().admin.pubDone : this.dict().admin.unpubDone, false, {
            label: this.dict().admin.undo,
            run: () => this.undoPublish(row.id, !next),
          });
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  // Deliberately NOT `takeUntilDestroyed` (plan B2 review): this runs from
  // the toast's own action button, up to 5s after the toggle above -- by
  // which point the visitor may already have navigated off this screen,
  // destroying this component. The revert must still reach the server
  // even then; an in-flight request cancelled by that navigation would
  // leave the undo silently incomplete. `this.destroyed` only guards this
  // component's own state/output afterwards, never the request itself.
  private undoPublish(id: string, previousValue: boolean): void {
    this.api.publish(this.collection(), id, previousValue).subscribe({
      next: () => {
        if (!this.destroyed) this.changed.emit();
      },
      error: (err: ApiError) => {
        if (!this.destroyed) this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
      },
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
