import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { AdminAuthService } from '../../../core/admin-auth.service';
import type { AdminPartner, AdminSiteSettings, PagedResult } from '../../../core/api-types.admin';
import { PARTNER_TYPES } from '../../../core/api-types.public';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { messageFor } from '../../../core/error-messages';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import type { ColumnDef, FieldDef, RowActionDef, ThumbnailDef, ValidationResult } from '../kernel/collection-config';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { MdFieldComponent } from '../kernel/md-field.component';
import { mintPreviewToken, partnerPreviewHref } from '../kernel/preview-link';
import { publicPageHref } from '../kernel/public-page-link';
import { LogoCheckPanelComponent } from './logo-check-panel.component';

/** Doc 51 §3.2: the API's limits, checked before saving. */
export const PARTNER_BRIEF_MAX = 600;
const HTTP_URL_RE = /^https?:\/\/\S+$/i;
/** The API's slug shape (lowercase words joined by single hyphens). */
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Doc 52 §3.4: the client-side mirror of the API's partner rules — the URL
 * must be http(s), an edited slug must keep the API's shape, and a published partner shown on the landing page needs
 * a logo (doc 51 D5; the API answers 409 PUBLISH_BLOCKED otherwise).
 */
export function validatePartner(
  d: Record<string, unknown>,
  msg: { badUrl: string; badSlug: string; needLogo: string; badYear?: string; logoRules?: string },
  logoBlocked = false,
): ValidationResult {
  if ('slug' in d && !SLUG_RE.test(String(d['slug'] ?? '').trim())) return { field: 'slug', message: msg.badSlug };
  // API 024: an optional year, 1900–2100.
  const year = d['year'];
  if (year !== null && year !== undefined && year !== '' && (!Number.isInteger(Number(year)) || Number(year) < 1900 || Number(year) > 2100)) {
    return { field: 'year', message: msg.badYear ?? msg.badUrl };
  }
  // The logo panel found a hard rule failing (the API refuses the same logo).
  if (logoBlocked && d['logoAssetId']) return { field: 'logoAssetId', message: msg.logoRules ?? msg.needLogo };
  const url = String(d['url'] ?? '').trim();
  if (url && !HTTP_URL_RE.test(url)) return { field: 'url', message: msg.badUrl };
  if (d['isPublished'] && d['showOnHome'] && !d['logoAssetId']) return { field: 'logoAssetId', message: msg.needLogo };
  return null;
}

/** The landing page's partners (published and shown there), in their current order. */
export function homeOrder(rows: AdminPartner[]): AdminPartner[] {
  return rows.filter((r) => r.isPublished && r.showOnHome).sort((a, b) => a.homeSortOrder - b.homeSortOrder || Number(a.id) - Number(b.id));
}

/** `ids` with the one at `index` swapped with its neighbour in `dir`. */
export function moveId(ids: string[], index: number, dir: -1 | 1): string[] {
  const to = index + dir;
  if (to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

const EMPTY: Partial<AdminPartner> = {
  nameAr: '', nameEn: '', type: 'supporter', year: null, briefAr: '', briefEn: '', bodyAr: '', bodyEn: '', logoAssetId: null, url: '',
  isPublished: true, showOnHome: false, showOnPage: true,
};

type SectionSettings = Required<Pick<AdminSiteSettings, 'partnersHomeLimit' | 'partnersHomeStyle'>> & Pick<AdminSiteSettings, 'partnersPageIntroAr' | 'partnersPageIntroEn'>;

/**
 * Doc 52 §3.4 — the partners dashboard, three panels (stacked on phones):
 * 1. every partner: placement toggles (landing page / partners page) saved
 *    inline, and ↑/↓ for the partners page order (`sort_order`, the kernel's
 *    reorder);
 * 2. the landing page order: only the partners shown there, ↑/↓ saved
 *    through POST /admin/partners/home-order, with a line at the section's
 *    limit;
 * 3. the section's settings (limit, logos/cards, page intro) — site
 *    settings, so admin only; editors see the panel read-only.
 * ↑/↓ rather than drag: the codebase has no drag-and-drop and doc 52 rules
 * out a new UI library.
 */
@Component({
  selector: 'app-admin-partners',
  imports: [FormsModule, CollectionTableComponent, InlineEditorComponent, MdFieldComponent, LogoCheckPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · {{ dict().partners.title }}</span>
        <h1>{{ dict().admin.menu.partners }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="listHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="partners"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [previewLabel]="!isNew() ? dict().admin.preview : null"
      (previewClick)="preview(editing() ?? {})"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
      (draftChange)="liveDraft.set($event)"
    >
      <!-- Library & partners redesign: the chosen logo's checks, fixes and previews. -->
      <div adm-editor-extra class="full">
        <app-logo-check-panel [assetId]="liveLogo()" (fixed)="onLogoFixed($event)" (blocked)="logoBlocked.set($event)" />
      </div>
    </app-inline-editor>

    <div class="panel">
      <h3>{{ t().allT }} <span class="pill ok">{{ rows().length }}</span></h3>
      <p class="text-muted-sm">{{ t().allP }}</p>
      <app-collection-table collection="partners" [rows]="rows()" [total]="total()" [columns]="columns()" [thumbnail]="thumbnail" [rowActions]="rowActions()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>

    <div class="panel">
      <h3>{{ t().homeT }} <span class="pill ok">{{ onHome().length }}</span></h3>
      <p class="text-muted-sm">{{ t().homeP }}</p>
      @if (!onHome().length) {
        <p>{{ t().noneOnHome }}</p>
      } @else {
        <ol class="home-order">
          @for (p of onHome(); track p.id; let i = $index; let first = $first; let last = $last) {
            @if (limit() !== null && i === limit()) {
              <li class="home-order-cut" role="separator">{{ t().cutoff.replace('{n}', '' + limit()) }}</li>
            }
            <li class="home-order-row" [class.beyond]="limit() !== null && i >= limit()!">
              <span class="n">{{ i + 1 }}</span>
              <span class="nm">{{ p.nameAr }}</span>
              <button type="button" class="btn btn-quiet xs" [disabled]="first || saving()" [attr.aria-label]="t().up + ' — ' + p.nameAr" (click)="moveHome(i, -1)">↑</button>
              <button type="button" class="btn btn-quiet xs" [disabled]="last || saving()" [attr.aria-label]="t().down + ' — ' + p.nameAr" (click)="moveHome(i, 1)">↓</button>
            </li>
          }
        </ol>
      }
    </div>

    <div class="panel">
      <h3>{{ t().settingsT }}</h3>
      <p class="text-muted-sm">{{ t().settingsP }}</p>
      @if (!isAdmin()) {
        <p class="adm-note">{{ t().settingsReadOnly }}</p>
      } @else if (settings(); as s) {
        <form class="edgrid" (ngSubmit)="saveSettings()">
          <div class="field">
            <label for="p_limit">{{ t().limit }}</label>
            <input id="p_limit" type="number" name="partnersHomeLimit" min="1" max="24" step="1" dir="ltr" [ngModel]="s.partnersHomeLimit" (ngModelChange)="setLimit($event)" />
          </div>
          <fieldset class="field style-pick">
            <legend>{{ t().style }}</legend>
            <label class="chk"><input type="radio" name="partnersHomeStyle" value="cards" [ngModel]="s.partnersHomeStyle" (ngModelChange)="patch({ partnersHomeStyle: $event })" /> {{ t().styleCards }}</label>
            <label class="chk"><input type="radio" name="partnersHomeStyle" value="logos" [ngModel]="s.partnersHomeStyle" (ngModelChange)="patch({ partnersHomeStyle: $event })" /> {{ t().styleLogos }}</label>
            <label class="chk"><input type="radio" name="partnersHomeStyle" value="spotlight" [ngModel]="s.partnersHomeStyle" (ngModelChange)="patch({ partnersHomeStyle: $event })" /> {{ t().styleSpotlight }} <span class="text-muted-sm">— {{ t().styleSpotlightHint }}</span></label>
          </fieldset>
          <div class="field full">
            <app-md-field fieldId="p_introAr" name="partnersPageIntroAr" [label]="t().introAr" [value]="s.partnersPageIntroAr" [countLabel]="dict().libPage.count" (valueChange)="patch({ partnersPageIntroAr: $event })" />
          </div>
          <div class="field full">
            <app-md-field fieldId="p_introEn" name="partnersPageIntroEn" [label]="t().introEn" [value]="s.partnersPageIntroEn" [countLabel]="dict().libPage.count" (valueChange)="patch({ partnersPageIntroEn: $event })" />
          </div>
          <div class="full">
            <button type="submit" class="btn btn-primary sm" [disabled]="saving()">{{ dict().admin.save }}</button>
          </div>
        </form>
      }
    </div>
  `,
})
export class AdminPartnersComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetLookup = inject(AssetLookupService);

  readonly dict = this.localeSvc.dict;
  readonly t = computed(() => this.dict().admin.d52p);
  readonly isAdmin = this.auth.isAdmin;
  readonly listHref = computed(() => publicPageHref(this.localeSvc.locale(), 'partners'));

  readonly rows = signal<AdminPartner[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);
  readonly saving = signal(false);
  readonly settings = signal<SectionSettings | null>(null);

  readonly onHome = computed(() => homeOrder(this.rows()));
  /** The section's limit — known to an admin only (site settings are admin-only). */
  readonly limit = computed(() => this.settings()?.partnersHomeLimit ?? null);

  readonly thumbnail: ThumbnailDef<AdminPartner> = {
    publicId: (r) => this.assetLookup.byId(r.logoAssetId)?.publicId,
    alt: () => '',
    kind: () => 'logo',
  };

  readonly columns = computed<ColumnDef<AdminPartner>[]>(() => {
    const a = this.dict().admin;
    const t = this.t();
    return [
      { label: a.fNameAr, value: (r) => r.nameAr, isPrimary: true, secondary: (r) => r.nameEn },
      { label: a.logo.fType, value: (r) => this.dict().partners.groups[r.type ?? 'supporter'] },
      { label: t.colSlug, value: (r) => r.slug, mono: true },
      { label: t.colHome, value: (r) => (r.showOnHome ? '✓' : '—'), mono: true },
      { label: t.colPage, value: (r) => (r.showOnPage ? '✓' : '—'), mono: true },
    ];
  });

  /** Placement toggles, saved inline: one action per state, the other hidden. */
  readonly rowActions = computed<RowActionDef<AdminPartner>[]>(() => {
    const t = this.t();
    return [
      { label: t.onHome, hidden: (r) => r.showOnHome, run: (r) => this.setPlacement(r, { showOnHome: true }) },
      { label: t.offHome, hidden: (r) => !r.showOnHome, run: (r) => this.setPlacement(r, { showOnHome: false }) },
      { label: t.onPage, hidden: (r) => r.showOnPage, run: (r) => this.setPlacement(r, { showOnPage: true }) },
      { label: t.offPage, hidden: (r) => !r.showOnPage, run: (r) => this.setPlacement(r, { showOnPage: false }) },
      {
        label: this.dict().admin.viewPage,
        hidden: (r) => !r.isPublished,
        run: (r) => window.open(publicPageHref(this.localeSvc.locale(), `partners/${r.slug}`), '_blank', 'noopener'),
      },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const t = this.t();
    const lg = a.logo;
    const slug: FieldDef[] = this.isNew() ? [] : [{ group: t.grpBasic, name: 'slug', label: t.fSlug, kind: 'text', dir: 'ltr', hint: t.slugHint, maxLength: 191 }];
    return [
      { group: t.grpBasic, name: 'nameAr', label: a.fNameAr, kind: 'text', required: true, maxLength: 191 },
      { group: t.grpBasic, name: 'nameEn', label: a.fNameEn, kind: 'text', dir: 'ltr', hint: this.isNew() ? t.slugHint : undefined, maxLength: 191 },
      ...slug,
      // API 024: the partners page group and the year the partnership started.
      { group: t.grpBasic, name: 'type', label: lg.fType, kind: 'select', options: PARTNER_TYPES.map((v) => ({ value: v, label: this.dict().partners.groups[v] })) },
      { group: t.grpBasic, name: 'year', label: lg.fYear, kind: 'number', hint: lg.fYearHint, dir: 'ltr' },
      { group: t.grpBasic, name: 'logoAssetId', label: a.fLogo, kind: 'asset', assetKind: 'image' },
      { group: t.grpBasic, name: 'url', label: a.fUrl, kind: 'text', dir: 'ltr', placeholder: 'https://', maxLength: 255 },
      { group: t.grpBrief, name: 'briefAr', label: a.fBriefAr, kind: 'textarea', maxLength: PARTNER_BRIEF_MAX, enforceMax: true },
      { group: t.grpBrief, name: 'briefEn', label: a.fBriefEn, kind: 'textarea', dir: 'ltr', maxLength: PARTNER_BRIEF_MAX, enforceMax: true },
      { group: t.grpBody, name: 'bodyAr', label: t.fBodyAr, kind: 'markdown', full: true, maxLength: 20000 },
      { group: t.grpBody, name: 'bodyEn', label: t.fBodyEn, kind: 'markdown', dir: 'ltr', full: true, maxLength: 20000 },
      { group: t.grpShow, name: 'isPublished', label: a.pub, kind: 'checkbox' },
      { group: t.grpShow, name: 'showOnHome', label: t.fShowOnHome, kind: 'checkbox' },
      { group: t.grpShow, name: 'showOnPage', label: t.fShowOnPage, kind: 'checkbox' },
    ];
  });

  readonly validate = (d: Record<string, unknown>): ValidationResult =>
    validatePartner(d, { ...this.t(), badYear: this.dict().admin.logo.badYear, logoRules: this.dict().admin.logo.mustFix }, this.logoBlocked());

  /** The editor's live draft (draftChange), so the logo panel follows the logo being picked. */
  readonly liveDraft = signal<Record<string, unknown>>({});
  readonly liveLogo = computed(() => (this.editing() ? ((this.liveDraft()['logoAssetId'] as string | null | undefined) ?? null) : null));
  readonly logoBlocked = signal(false);

  /**
   * A fixed copy of the logo was made: switch the form to it. The editor keeps
   * fields the admin touched when handed a new draft (inline-editor.component.ts),
   * so an existing partner is first re-based on the live draft, then given the
   * new logo on the next tick; a new partner's draft is simply replaced.
   */
  onLogoFixed(assetId: string): void {
    const latest = { ...this.liveDraft() };
    if (latest['id']) {
      this.editing.set(latest);
      setTimeout(() => this.editing.set({ ...latest, logoAssetId: assetId }));
    } else {
      this.editing.set({ ...latest, logoAssetId: assetId });
    }
  }

  constructor() {
    this.load();
    if (this.isAdmin()) this.loadSettings();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminPartner>>('partners', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  private loadSettings(): void {
    this.api
      .raw<AdminSiteSettings>('get', '/settings')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((s) =>
        this.settings.set({
          partnersHomeLimit: s.partnersHomeLimit ?? 8,
          partnersHomeStyle: s.partnersHomeStyle ?? 'cards',
          partnersPageIntroAr: s.partnersPageIntroAr ?? null,
          partnersPageIntroEn: s.partnersPageIntroEn ?? null,
        }),
      );
  }

  /**
   * Toggles one placement flag. On failure the table reloads (the toggle
   * reverts) and the toast names the reason — a 409 on the logo field is
   * the API's "logo required on the landing page" (doc 51 D5).
   */
  setPlacement(row: AdminPartner, patch: Partial<Pick<AdminPartner, 'showOnHome' | 'showOnPage'>>): void {
    this.api
      .update<AdminPartner>('partners', row.id, patch)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.show(this.dict().admin.saved);
          this.load();
        },
        error: (err: ApiError) => {
          this.load();
          this.toast.show(this.placementError(err), true);
        },
      });
  }

  placementError(err: ApiError): string {
    const body = err.error as { field?: string } | null;
    if (err.status === 409 && body?.field === 'logoAssetId') return this.t().needLogo;
    return err.uiMessage ?? messageFor(err.code, this.localeSvc.locale());
  }

  /** Moves one landing-page partner up or down and saves the whole order. */
  moveHome(index: number, dir: -1 | 1): void {
    const ids = moveId(
      this.onHome().map((p) => p.id),
      index,
      dir,
    );
    this.saving.set(true);
    this.api
      .raw<{ reordered: number }>('post', '/partners/home-order', { ids })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.show(this.t().orderSaved);
          this.load();
        },
        error: (err: ApiError) => {
          this.saving.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
          this.load();
        },
      });
  }

  patch(change: Partial<SectionSettings>): void {
    this.settings.update((s) => (s ? { ...s, ...change } : s));
  }

  /** Sends only this section's four fields — the PUT merges, never replaces, the rest of the site settings. */
  saveSettings(): void {
    const s = this.settings();
    if (!s) return;
    this.saving.set(true);
    this.api
      .raw<AdminSiteSettings>('put', '/settings', partnerSettingsBody(s))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.show(this.dict().admin.saved);
        },
        error: (err: ApiError) => {
          this.saving.set(false);
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  /** Mints a preview token and opens the partner's page with it (noindex there). */
  preview(draft: Record<string, unknown>): void {
    const id = draft['id'] as string | undefined;
    const slug = draft['slug'] as string | undefined;
    if (!id || !slug) return;
    const tab = window.open('', '_blank');
    mintPreviewToken(this.api, 'partners', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = partnerPreviewHref(this.localeSvc.locale(), slug, res.token);
          if (tab) {
            tab.opener = null;
            tab.location.href = url;
          } else {
            window.location.href = url;
          }
        },
        error: (err: ApiError) => {
          tab?.close();
          this.toast.show(err.uiMessage ?? messageFor(err.code, this.localeSvc.locale()), true);
        },
      });
  }

  /** A cleared number field arrives as null: kept as NaN so saving falls back to 8, not 0. */
  setLimit(value: number | null): void {
    this.patch({ partnersHomeLimit: value === null ? NaN : +value });
  }

  add(): void {
    this.isNew.set(true);
    this.editing.set({ ...EMPTY });
  }

  onEdit(row: AdminPartner): void {
    this.isNew.set(false);
    // AFRICA-PERF-2.6: the list may leave out long text; edit the full row.
    // If that read fails the list row still opens: buildBody never sends a
    // field the draft lacks, so nothing is erased.
    this.api.get<AdminPartner>('partners', row.id).subscribe({
      next: (full) => this.editing.set({ ...full }),
      error: () => this.editing.set({ ...row }),
    });
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }
}

/** The API's 1–24 bound; a blank field (NaN) falls back to the default 8, and 0 is kept in range as 1. */
function homeLimit(value: number): number {
  return Number.isFinite(value) ? Math.min(24, Math.max(1, Math.round(value))) : 8;
}

/** The PUT /admin/settings body for this section: exactly its four fields, empty intros as null. */
export function partnerSettingsBody(s: SectionSettings): Record<string, unknown> {
  return {
    partnersHomeLimit: homeLimit(s.partnersHomeLimit),
    partnersHomeStyle: s.partnersHomeStyle,
    partnersPageIntroAr: s.partnersPageIntroAr?.trim() ? s.partnersPageIntroAr : null,
    partnersPageIntroEn: s.partnersPageIntroEn?.trim() ? s.partnersPageIntroEn : null,
  };
}
