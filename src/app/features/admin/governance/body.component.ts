import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminGovernanceBody, PagedResult } from '../../../core/api-types.admin';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { FieldDef } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';
import { messageFor } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';

/** The governance body this screen edits, and its public hub page. */
const BODY_SLUG = 'assembly';
const HUB_PATH = 'governance/general-assembly';

/**
 * Doc 52 §1.6 — the General Assembly's hub page (`admin/bodies/:id`, found
 * by slug): names, summary, cover, intro (Markdown) and published. Members
 * and meetings keep their own screens; the shortcuts open them filtered to
 * this body. "Open page" is disabled while the body is unpublished — the
 * hub would answer 404 (the API has no preview for it).
 */
@Component({
  selector: 'app-admin-body',
  imports: [RouterLink, InlineEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.pageOf }} · {{ dict().gov['general-assembly'] }}</span>
        <h1>{{ dict().admin.menu.assembly }}</h1>
      </div>
      <div class="row">
        @if (body(); as b) {
          <button type="button" class="btn btn-primary sm" (click)="edit(b)">{{ dict().admin.edit }}</button>
          @if (b.isPublished) {
            <a class="btn btn-ghost sm" [href]="hubHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
          } @else {
            <button type="button" class="btn btn-ghost sm" disabled [attr.title]="dict().admin.d52.unpublishedHint">{{ dict().admin.open }} →</button>
          }
        }
      </div>
    </div>
    <p class="adm-note">{{ dict().admin.d52.hubP }}</p>
    <app-inline-editor collection="bodies" [fields]="fields()" [draftInput]="editing()" [isNew]="false" (saved)="onSaved()" (cancelled)="editing.set(null)" />
    @if (body(); as b) {
      <div class="panel">
        <h3>
          {{ b.nameAr }}
          <span class="pill" [class.ok]="b.isPublished" [class.warn]="!b.isPublished">{{ b.isPublished ? dict().admin.pub : dict().admin.draft }}</span>
        </h3>
        @if (!b.isPublished) {
          <p class="text-muted-sm">{{ dict().admin.d52.unpublishedHint }}</p>
        }
        <div class="row body-shortcuts">
          <a class="btn btn-ghost sm" [routerLink]="['/admin', 'governance', 'members']" [queryParams]="{ bodyId: b.id }">{{ dict().admin.d52.manageMembers }}</a>
          <a class="btn btn-ghost sm" [routerLink]="['/admin', 'governance', 'meetings']" [queryParams]="{ bodyId: b.id }">{{ dict().admin.d52.manageMeetings }}</a>
        </div>
      </div>
    } @else if (loadError(); as message) {
      <div class="panel">
        <p>{{ message }}</p>
      </div>
    } @else if (missing()) {
      <div class="panel">
        <p>{{ dict().admin.d52.notFound }}</p>
      </div>
    }
  `,
})
export class AdminBodyComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly body = signal<AdminGovernanceBody | null>(null);
  readonly missing = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly hubHref = computed(() => publicPageHref(this.localeSvc.locale(), HUB_PATH));

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const d = a.d52;
    return [
      { group: d.grpBasic, name: 'nameAr', label: a.fNameAr, kind: 'text', required: true, maxLength: 191 },
      { group: d.grpBasic, name: 'nameEn', label: a.fNameEn, kind: 'text', dir: 'ltr', maxLength: 191 },
      { group: d.grpBasic, name: 'descriptionAr', label: d.fDescAr, kind: 'textarea', full: true },
      { group: d.grpBasic, name: 'descriptionEn', label: d.fDescEn, kind: 'textarea', dir: 'ltr', full: true },
      { group: d.grpBasic, name: 'isPublished', label: a.pub, kind: 'checkbox' },
      { group: d.grpPage, name: 'coverAssetId', label: d.fCover, kind: 'asset', assetKind: 'image' },
      { group: d.grpPage, name: 'introAr', label: d.fIntroAr, kind: 'markdown', full: true, maxLength: 20000 },
      { group: d.grpPage, name: 'introEn', label: d.fIntroEn, kind: 'markdown', dir: 'ltr', full: true, maxLength: 20000 },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminGovernanceBody>>('bodies', { limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const body = res.data.find((b) => b.slug === BODY_SLUG) ?? null;
          this.loadError.set(null);
          this.body.set(body);
          this.missing.set(!body);
        },
        error: (err: ApiError) => this.loadError.set(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale())),
      });
  }

  edit(b: AdminGovernanceBody): void {
    this.editing.set({ ...b });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}
