import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLanguage, AdminSiteSettings, PagedResult } from '../../../core/api-types.admin';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const EMPTY: Partial<AdminLanguage> = { code: '', nameAr: '', nameEn: '', nativeName: '', direction: 'ltr', url: '', isPublished: true };

/** `/gate` (page map): the settings singleton's `gate*` copy fields plus
 * the full `admin/languages` kernel table — two different resources on
 * one screen, matching the prototype's own `gate()` layout exactly. */
@Component({
  selector: 'app-admin-gate',
  imports: [FormsModule, CollectionTableComponent, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · /gate/</span>
        <h1>{{ dict().admin.menu.gate }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    @if (copyLoaded()) {
      <div class="panel">
        <h3>{{ localeSvc.locale() === 'ar' ? 'نصوص الصفحة' : 'Page copy' }}</h3>
        <form class="edgrid" (ngSubmit)="saveCopy()">
          <div class="field">
            <label for="g_gateTitleAr">{{ dict().admin.fTitleAr }}</label>
            <input id="g_gateTitleAr" type="text" [(ngModel)]="copy.gateTitleAr" name="gateTitleAr" />
          </div>
          <div class="field">
            <label for="g_gateTitleEn">{{ dict().admin.fTitleEn }}</label>
            <input id="g_gateTitleEn" type="text" dir="ltr" [(ngModel)]="copy.gateTitleEn" name="gateTitleEn" />
          </div>
          <div class="field full">
            <label for="g_gateLedeAr">{{ dict().admin.fSumAr }}</label>
            <textarea id="g_gateLedeAr" [(ngModel)]="copy.gateLedeAr" name="gateLedeAr"></textarea>
          </div>
          <div class="field full">
            <label for="g_gateLedeEn">{{ dict().admin.fSumEn }}</label>
            <textarea id="g_gateLedeEn" dir="ltr" [(ngModel)]="copy.gateLedeEn" name="gateLedeEn"></textarea>
          </div>
          <div class="full">
            <button class="btn btn-primary sm" type="submit" [disabled]="submittingCopy()">{{ dict().admin.save }}</button>
          </div>
        </form>
      </div>
    }
    <app-inline-editor collection="languages" [fields]="fields()" [draftInput]="editing()" [isNew]="isNew()" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    <div class="panel">
      <app-collection-table collection="languages" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
})
export class AdminGateComponent {
  protected readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), 'gate'));
  readonly rows = signal<AdminLanguage[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  readonly copyLoaded = signal(false);
  readonly submittingCopy = signal(false);
  copy: Pick<AdminSiteSettings, 'gateTitleAr' | 'gateTitleEn' | 'gateLedeAr' | 'gateLedeEn'> = { gateTitleAr: '', gateTitleEn: '', gateLedeAr: '', gateLedeEn: '' };

  readonly columns = computed<ColumnDef<AdminLanguage>[]>(() => {
    const a = this.dict().admin;
    return [
      { label: a.fCode, value: (r) => r.code, mono: true },
      { label: a.fName, value: (r) => r.nameAr, isPrimary: true },
      { label: a.fNative, value: (r) => r.nativeName },
      { label: a.fUrl, value: (r) => r.url ?? '—', mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    return [
      { name: 'code', label: a.fCode, kind: 'text', dir: 'ltr', required: true, placeholder: 'ha', maxLength: 5 },
      { name: 'direction', label: a.fDir, kind: 'select', options: [{ value: 'ltr', label: 'LTR' }, { value: 'rtl', label: 'RTL' }] },
      { name: 'nameAr', label: a.fNameAr, kind: 'text', required: true, maxLength: 120 },
      { name: 'nameEn', label: a.fNameEn, kind: 'text', dir: 'ltr', maxLength: 120 },
      { name: 'nativeName', label: a.fNative, kind: 'text', dir: 'auto', required: true, maxLength: 120 },
      { name: 'url', label: a.fUrl, kind: 'text', dir: 'ltr', placeholder: 'https://', maxLength: 255 },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  constructor() {
    this.load();
    this.api
      .raw<AdminSiteSettings>('get', '/settings')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.copy = { gateTitleAr: res.gateTitleAr, gateTitleEn: res.gateTitleEn, gateLedeAr: res.gateLedeAr, gateLedeEn: res.gateLedeEn };
        this.copyLoaded.set(true);
      });
  }

  saveCopy(): void {
    this.submittingCopy.set(true);
    this.api
      .raw<AdminSiteSettings>('put', '/settings', this.copy)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submittingCopy.set(false);
          this.toast.show(this.dict().admin.saved);
        },
        error: (err: ApiError) => {
          this.submittingCopy.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  load(): void {
    this.api
      .list<PagedResult<AdminLanguage>>('languages', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ ...EMPTY });
  }

  onEdit(row: AdminLanguage): void {
    this.isNew.set(false);
    this.editing.set({ ...row });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
