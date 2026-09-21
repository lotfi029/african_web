import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { CACHE_TAGS, type AdminCacheStats } from '../../../core/api-types.admin';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';

/** `admin/cache` — tag names are the 6 real, enumerated served/purged
 * tags from `cache-tag-registry.ts` (`CACHE_TAGS`), never free-texted.
 * `DELETE admin/cache` with no `tag` at all clears everything —
 * confirmed at the source (`cache.controller.ts`) — so the full-clear
 * button gets its own, more serious confirm dialog, distinct from a
 * single tag's plain button. */
@Component({
  selector: 'app-admin-cache',
  imports: [DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <h1>{{ dict().admin.menu.cache }}</h1>
      </div>
    </div>
    @if (stats(); as s) {
      <div class="kcards">
        <div class="kc kc--static">
          <b>{{ s.entries }}</b>
          <span>{{ dict().admin.cacheEntries }} / {{ s.maxEntries }}</span>
        </div>
        <div class="kc kc--static">
          <b>{{ (s.hitRate * 100).toFixed(0) }}%</b>
          <span>hit rate ({{ s.hits }}/{{ s.hits + s.misses }})</span>
        </div>
        <div class="kc kc--static">
          <b>{{ s.uptimeSeconds }}</b>
          <span>uptime (s)</span>
        </div>
      </div>
    }
    <div class="panel">
      <h3>{{ dict().admin.cacheClearTag }}</h3>
      <div class="row g8 wrap">
        @for (tag of tags; track tag) {
          <button type="button" class="btn btn-quiet sm" (click)="clearTag(tag)">{{ tag }}</button>
        }
      </div>
      <button type="button" class="btn btn-danger sm mt-16" (click)="confirmingAll.set(true)">{{ dict().admin.cacheClearAll }}</button>
    </div>

    <app-dialog [open]="confirmingAll()" [heading]="dict().admin.confirmClearAllT" (close)="confirmingAll.set(false)">
      <p>{{ dict().admin.confirmClearAllP }}</p>
      <div class="row mt-18">
        <button type="button" class="btn btn-danger sm" (click)="clearAll()">{{ dict().admin.yes }}</button>
        <button type="button" class="btn btn-ghost sm" (click)="confirmingAll.set(false)">{{ dict().admin.cancel }}</button>
      </div>
    </app-dialog>
  `,
})
export class AdminCacheComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly tags = CACHE_TAGS;
  readonly stats = signal<AdminCacheStats | null>(null);
  readonly confirmingAll = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .raw<AdminCacheStats>('get', '/cache/stats')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.stats.set(res));
  }

  clearTag(tag: string): void {
    this.api
      .raw<{ purged: number; tag: string | null }>('delete', '/cache', undefined, { tag })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.toast.show(`${tag}: ${res.purged}`);
          this.load();
        },
        error: (err: ApiError) => this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true),
      });
  }

  clearAll(): void {
    this.api
      .raw<{ purged: number; tag: string | null }>('delete', '/cache')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.confirmingAll.set(false);
          this.toast.show(`${res.purged}`);
          this.load();
        },
        error: (err: ApiError) => {
          this.confirmingAll.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }
}
