import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { registerUnsavedWork } from '../../../core/unsaved-work.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { messageForProblem } from '../../../core/error-messages';
import type { ApiError } from '../../../core/interceptors/error.interceptor';
import type { AdminLanguage, AdminResolvedLink } from '../../../core/api-types.admin';
import type { LibraryFeedRow, MediaAsset } from '../../../core/api-types.public';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { LibraryCardComponent } from '../../../shared/ui/library-card/library-card.component';
import { AssetPickerComponent } from '../kernel/asset-picker.component';
import { AssetLookupService } from '../kernel/asset-lookup.service';
import { libraryPreviewHref, mintPreviewToken } from '../kernel/preview-link';
import { ADMIN_LIB, ITEM_KEYS, DOC_KEYS, TYPE_SOURCES, PROVIDER_NAMES, formatClock, parseClock, type AdminLibType } from './library-admin';

type Step = 1 | 2 | 3;
type Draft = Record<string, unknown>;
type SaveMode = 'publish' | 'draft' | 'keep';

const HTTP_RE = /^https?:\/\/\S+$/i;
/** Mirrors the API's externalUrl rule: an http(s) URL or a site path with a single leading "/". */
const LINK_RE = /^(https?:\/\/\S+|\/(?!\/)\S*)$/i;
/** Mirrors the API's refusal of a pasted /files/<id>: no row owns that upload, so visitors would get 404. */
const OWN_FILE_RE = /^\/files\//i;

/**
 * Library redesign, admin option B — the paste-first wizard behind "Add item"
 * and "Edit" on the one library screen (library-hub.component.ts):
 *
 *   1 Source  — paste a provider link (checked at once with
 *               POST admin/library/resolve: provider, preview, duplicate,
 *               and which sections accept it), or pick a photo / PDF.
 *   2 Details — filled in from the provider where empty (marked), the
 *               cover locked once the editor picks one (the API keeps it).
 *   3 Review  — the card as the site will show it, a readiness checklist
 *               that mirrors the API's publish rules, then draft or publish.
 *
 * On edit only the changed fields are sent, so an untouched link is never
 * re-resolved and an existing cover is never replaced.
 */
@Component({
  selector: 'app-library-wizard',
  imports: [DialogComponent, ImgComponent, LibraryCardComponent, AssetPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './library-wizard.component.css',
  template: `
    <app-dialog [open]="open()" [heading]="heading()" [wide]="true" (close)="requestClose()">
      <div class="lw" dir="auto">
        <ol class="lw-steps" [attr.aria-label]="w().step.replace('{n}', '' + step())">
          @for (s of steps; track s.n) {
            <li [class.on]="step() === s.n" [class.done]="step() > s.n" [attr.aria-current]="step() === s.n ? 'step' : null">
              <button type="button" [disabled]="!canGoTo(s.n)" (click)="step.set(s.n)"><span class="n">{{ step() > s.n ? '✓' : s.n }}</span> {{ w()[s.key] }}</button>
            </li>
          }
        </ol>

        @if (step() === 1) {
          @if (isNew()) {
            <fieldset class="lw-types">
              <legend>{{ w().where }}</legend>
              @for (t of typeOptions(); track t.type) {
                <label [class.on]="t.type === type()" [class.off]="t.off" [attr.title]="t.off ? w().typeOff.replace('{p}', providerName()) : null">
                  <input type="radio" name="lw-type" [checked]="t.type === type()" [disabled]="t.off" (change)="setType(t.type)" /> {{ t.label }}
                </label>
              }
            </fieldset>
          }

          @if (isLink()) {
            <div class="lw-field">
              <label for="lw-src">{{ w().paste }} <span aria-hidden="true">*</span></label>
              <div class="lw-row">
                <input id="lw-src" dir="ltr" type="url" inputmode="url" [value]="str('sourceUrl')" (input)="onLinkInput($any($event.target).value)" (paste)="onLinkPaste($event)" placeholder="https://" [attr.aria-describedby]="'lw-src-h'" />
                <button type="button" class="btn btn-ghost sm" [disabled]="resolving() || !str('sourceUrl')" (click)="resolve()">{{ resolving() ? w().checking : w().check }}</button>
              </div>
              <p id="lw-src-h" class="lw-hint">{{ w().pasteHint }}</p>
              @if (linkError(); as e) {
                <p class="lw-msg bad" role="alert">{{ e }}</p>
              }
              @if (resolved(); as r) {
                @if (r.duplicateOf && r.duplicateOf.id !== draftId()) {
                  <p class="lw-msg warn" role="status">⚠ {{ w().dup.replace('{title}', r.duplicateOf.titleAr) }} <button type="button" class="lw-link" (click)="openExisting.emit(r.duplicateOf.id)">{{ w().dupOpen }}</button></p>
                }
                <div class="lw-prov">
                  @if (r.artworkUrl) {
                    <img [src]="r.artworkUrl" alt="" referrerpolicy="no-referrer" loading="lazy" />
                  }
                  <div>
                    <b>{{ w().fromProvider.replace('{p}', providerName()) }}</b>
                    @if (r.title) {
                      <span>{{ r.title }}</span>
                    }
                    @if (r.durationSeconds) {
                      <span dir="ltr">{{ clock(r.durationSeconds) }}</span>
                    }
                    @if (!compatible()) {
                      <span class="lw-msg bad">{{ w().mismatch.replace('{p}', providerName()) }}</span>
                    } @else {
                      <span class="lw-msg ok">✓ {{ w().detected.replace('{p}', providerName()) }}</span>
                    }
                  </div>
                </div>
              }
            </div>
          } @else if (type() === 'image') {
            <div class="lw-field">
              <span class="lw-label">{{ w().image }} <span aria-hidden="true">*</span></span>
              <div class="lw-asset">
                @if (asset('coverAssetId'); as a) {
                  <span class="lw-thumb"><app-img [publicId]="a.publicId" [alt]="a.altAr ?? ''" sizes="160px" /></span>
                } @else {
                  <span class="lw-thumb empty">{{ w().none }}</span>
                }
                <button type="button" class="btn btn-ghost sm" (click)="picker.set({ field: 'coverAssetId', kind: 'image' })">{{ draft()['coverAssetId'] ? w().change : w().choose }}</button>
              </div>
              <p class="lw-hint">{{ w().imageHint }}</p>
            </div>
          } @else {
            <div class="lw-field">
              <span class="lw-label">{{ w().pdf }}</span>
              <div class="lw-asset">
                @if (draft()['fileAssetId']) {
                  <span class="lw-thumb pdf">PDF</span>
                  <button type="button" class="btn btn-quiet sm" (click)="set('fileAssetId', null)">{{ w().remove }}</button>
                } @else {
                  <span class="lw-thumb empty">{{ w().none }}</span>
                }
                <button type="button" class="btn btn-ghost sm" (click)="picker.set({ field: 'fileAssetId', kind: 'pdf' })">{{ draft()['fileAssetId'] ? w().change : w().choose }}</button>
              </div>
              <p class="lw-hint">{{ w().pdfHint }}</p>
            </div>
            <div class="lw-field">
              <label for="lw-ext">{{ w().orLink }}</label>
              <input id="lw-ext" dir="ltr" [value]="str('externalUrl')" (input)="set('externalUrl', $any($event.target).value)" placeholder="https://" />
              @if (str('externalUrl') && !extValid()) {
                <p class="lw-msg bad" role="alert">{{ extIsOwnFile() ? w().ownFile : a().wf.badLink }}</p>
              }
            </div>
          }
        }

        @if (step() === 2) {
          @if (filledFrom(); as p) {
            <p class="lw-msg ok" role="status">{{ w().used.replace('{p}', p) }}</p>
          }
          <div class="lw-grid">
            <div class="lw-field">
              <label for="lw-tar">{{ a().fTitleAr }} <span aria-hidden="true">*</span> @if (auto().has('titleAr')) { <small class="lw-auto">✦ {{ w().autoFilled }}</small> }</label>
              <input id="lw-tar" [value]="str('titleAr')" maxlength="191" (input)="set('titleAr', $any($event.target).value)" />
            </div>
            <div class="lw-field">
              <label for="lw-ten">{{ a().fTitleEn }}</label>
              <input id="lw-ten" dir="ltr" [value]="str('titleEn')" maxlength="191" (input)="set('titleEn', $any($event.target).value)" />
            </div>
            @if (isItem()) {
              <div class="lw-field">
                <label for="lw-nat">{{ a().fNative2 }}</label>
                <input id="lw-nat" dir="auto" [value]="str('nativeTitle')" maxlength="191" (input)="set('nativeTitle', $any($event.target).value)" />
              </div>
            }
            <div class="lw-field">
              <label for="lw-lang">{{ a().fLang }} @if (isItem()) { <span aria-hidden="true">*</span> }</label>
              <select id="lw-lang" (change)="set('languageCode', $any($event.target).value)">
                <option value="" [selected]="!str('languageCode')">—</option>
                @for (l of languages(); track l.code) {
                  <option [value]="l.code" [selected]="str('languageCode') === l.code">{{ l.nameAr }} · {{ l.nativeName }}</option>
                }
              </select>
            </div>
            @if (isLink()) {
              <div class="lw-field">
                <label for="lw-by">{{ a().fByAr }}</label>
                <input id="lw-by" [value]="str('presenterAr')" maxlength="191" (input)="set('presenterAr', $any($event.target).value)" />
              </div>
              <div class="lw-field">
                <label for="lw-byen">{{ a().fByEn }}</label>
                <input id="lw-byen" dir="ltr" [value]="str('presenterEn')" maxlength="191" (input)="set('presenterEn', $any($event.target).value)" />
              </div>
              <div class="lw-field">
                <label for="lw-dur">{{ a().fDur }} @if (auto().has('durationSeconds')) { <small class="lw-auto">✦ {{ w().autoFilled }}</small> }</label>
                <input id="lw-dur" dir="ltr" placeholder="mm:ss" [value]="clock(num('durationSeconds'))" (change)="set('durationSeconds', parse($any($event.target).value))" />
              </div>
            }
            @if (type() === 'podcast') {
              <div class="lw-field">
                <label for="lw-ser">{{ a().fSeriesAr }}</label>
                <input id="lw-ser" [value]="str('seriesAr')" maxlength="191" (input)="set('seriesAr', $any($event.target).value)" />
              </div>
              <div class="lw-field">
                <label for="lw-seren">{{ a().fSeriesEn }}</label>
                <input id="lw-seren" dir="ltr" [value]="str('seriesEn')" maxlength="191" (input)="set('seriesEn', $any($event.target).value)" />
              </div>
              <div class="lw-field">
                <label for="lw-ep">{{ a().fEp }}</label>
                <input id="lw-ep" type="number" min="0" dir="ltr" [value]="str('episodeNo')" (input)="set('episodeNo', $any($event.target).value === '' ? null : +$any($event.target).value)" />
              </div>
            }
            @if (type() === 'book') {
              <div class="lw-field">
                <label for="lw-au">{{ a().libDocs.fAuthorAr }}</label>
                <input id="lw-au" [value]="str('authorAr')" maxlength="191" (input)="set('authorAr', $any($event.target).value)" />
              </div>
              <div class="lw-field">
                <label for="lw-auen">{{ a().libDocs.fAuthorEn }}</label>
                <input id="lw-auen" dir="ltr" [value]="str('authorEn')" maxlength="191" (input)="set('authorEn', $any($event.target).value)" />
              </div>
            }
            @if (isItem()) {
              <div class="lw-field">
                <label for="lw-date">{{ a().fDate }}</label>
                <input id="lw-date" type="date" dir="ltr" [value]="str('publishedOn')" (input)="set('publishedOn', $any($event.target).value)" />
              </div>
            }
            @if (type() !== 'image') {
              <div class="lw-field full">
                <span class="lw-label">{{ w().cover }}</span>
                <div class="lw-asset">
                  @if (asset('coverAssetId'); as c) {
                    <span class="lw-thumb"><app-img [publicId]="c.publicId" [alt]="c.altAr ?? ''" sizes="160px" /></span>
                    <span class="lw-hint">{{ w().coverLocked }}</span>
                    <button type="button" class="btn btn-quiet sm" (click)="set('coverAssetId', null)">{{ w().remove }}</button>
                  } @else {
                    <span class="lw-thumb empty">{{ w().coverNone }}</span>
                    @if (isLink() && resolved()?.artworkUrl) {
                      <span class="lw-hint">{{ w().coverAuto.replace('{p}', providerName()) }}</span>
                    }
                  }
                  <button type="button" class="btn btn-ghost sm" (click)="picker.set({ field: 'coverAssetId', kind: 'image' })">{{ draft()['coverAssetId'] ? w().change : w().choose }}</button>
                </div>
              </div>
            }
            <div class="lw-field full">
              <label for="lw-dar">{{ a().fSumAr }}</label>
              <textarea id="lw-dar" rows="3" (input)="set('descriptionAr', $any($event.target).value)">{{ str('descriptionAr') }}</textarea>
            </div>
            <div class="lw-field full">
              <label for="lw-den">{{ a().fSumEn }}</label>
              <textarea id="lw-den" rows="3" dir="ltr" (input)="set('descriptionEn', $any($event.target).value)">{{ str('descriptionEn') }}</textarea>
            </div>
          </div>
        }

        @if (step() === 3) {
          <div class="lw-review">
            <div>
              <h3>{{ w().asSite }}</h3>
              <div class="lw-card"><app-library-card [row]="previewRow()" [languageLabel]="previewLang()" /></div>
            </div>
            <div class="lw-ready">
              <h3>{{ w().ready }}</h3>
              <ul role="list">
                @for (c of checklist(); track c.label) {
                  <li [class.ok]="c.ok" [class.opt]="c.optional && !c.ok"><span aria-hidden="true">{{ c.ok ? '✓' : c.optional ? '•' : '✗' }}</span> {{ c.label }}</li>
                }
              </ul>
              @if (!isNew()) {
                <label class="lw-check"><input type="checkbox" [checked]="!!draft()['isPublished']" (change)="set('isPublished', $any($event.target).checked)" /> {{ w().publish }}</label>
              }
              @if (isItem()) {
                <label class="lw-check"><input type="checkbox" [checked]="!!draft()['isFeatured']" (change)="set('isFeatured', $any($event.target).checked)" /> {{ w().featured }}</label>
              }
              @if (draft()['isPublished'] && !publishReady()) {
                <p class="lw-msg bad" role="alert">{{ w().notReady }}</p>
              }
            </div>
          </div>
        }

        @if (error(); as e) {
          <p class="lw-msg bad" role="alert">{{ e }}</p>
        }

        <div class="lw-foot">
          @if (step() > 1) {
            <button type="button" class="btn btn-ghost" (click)="step.set(prevStep())">{{ w().back }}</button>
          }
          <span class="lw-sp"></span>
          @if (!isNew() && draftSlug()) {
            <button type="button" class="btn btn-quiet" (click)="preview()">{{ w().preview }}</button>
          }
          @if (step() < 3) {
            <button type="button" class="btn btn-primary" [disabled]="!stepValid()" (click)="next()">{{ w().next }}</button>
          } @else {
            @if (isNew()) {
              <button type="button" class="btn btn-ghost" [disabled]="saving() || !saveable()" (click)="save('draft')">{{ w().saveDraft }}</button>
              <button type="button" class="btn btn-primary" [disabled]="saving() || !publishReady()" (click)="save('publish')">{{ w().savePub }}</button>
            } @else {
              <button type="button" class="btn btn-primary" [disabled]="saving() || !saveable() || (!!draft()['isPublished'] && !publishReady())" (click)="save('keep')">{{ w().save }}</button>
            }
          }
        </div>
      </div>
    </app-dialog>

    <app-asset-picker [open]="!!picker()" [kindFilter]="picker()?.kind" (close)="picker.set(null)" (picked)="onPicked($event)" />
  `,
})
export class LibraryWizardComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly assets = inject(AssetLookupService);
  private readonly destroyRef = inject(DestroyRef);

  /** Open for this type; `row` is the item being edited, or null to add one. */
  readonly open = input(false);
  readonly initialType = input<AdminLibType>('audio');
  readonly row = input<Draft | null>(null);
  readonly languages = input<AdminLanguage[]>([]);
  readonly saved = output<void>();
  readonly closed = output<void>();
  /** The duplicate warning's "open it": the hub loads that item into the wizard. */
  readonly openExisting = output<string>();

  readonly a = computed(() => this.localeSvc.dict().admin);
  readonly w = computed(() => this.a().libW);
  readonly steps = [
    { n: 1 as Step, key: 's1' as const },
    { n: 2 as Step, key: 's2' as const },
    { n: 3 as Step, key: 's3' as const },
  ];

  readonly step = signal<Step>(1);
  readonly type = signal<AdminLibType>('audio');
  readonly draft = signal<Draft>({});
  private original: Draft = {};
  readonly resolved = signal<AdminResolvedLink | null>(null);
  readonly resolving = signal(false);
  readonly linkError = signal<string | null>(null);
  /** Fields the provider filled in (marked in step 2). */
  readonly auto = signal<ReadonlySet<string>>(new Set());
  readonly filledFrom = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly picker = signal<{ field: 'coverAssetId' | 'fileAssetId'; kind: 'image' | 'pdf' } | null>(null);
  private resolveSeq = 0;

  readonly isNew = computed(() => !this.draft()['id']);
  readonly draftId = computed(() => (this.draft()['id'] as string | undefined) ?? null);
  readonly draftSlug = computed(() => (this.draft()['slug'] as string | undefined) ?? null);
  readonly isLink = computed(() => ['audio', 'video', 'podcast'].includes(this.type()));
  readonly isItem = computed(() => ADMIN_LIB[this.type()].collection === 'library');
  readonly heading = computed(() => (this.isNew() ? this.w().addT : this.w().editT.replace('{title}', String(this.original['titleAr'] ?? ''))));
  readonly providerName = computed(() => PROVIDER_NAMES[this.resolved()?.sourceType ?? ''] ?? '');

  constructor() {
    // Review W2: a 401/403 on save re-prompts in place instead of navigating away from this draft.
    registerUnsavedWork(() => this.dirty());
    this.assets.ensureLoaded();
    // (Re)start whenever the dialog opens.
    effect(() => {
      if (!this.open()) return;
      const row = this.row();
      const type = this.initialType();
      untracked(() => this.start(row, type));
    });
  }

  private start(row: Draft | null, type: AdminLibType): void {
    const t = (row?.['type'] as AdminLibType | undefined) ?? type;
    this.type.set(t);
    const base = row ? { ...row } : { type: t, isPublished: false, isFeatured: false };
    this.original = { ...base };
    this.draft.set(base);
    this.resolved.set(null);
    this.linkError.set(null);
    this.auto.set(new Set());
    this.filledFrom.set(null);
    this.error.set(null);
    this.saving.set(false);
    this.step.set(row ? 2 : 1);
    // An existing link item: check its link quietly so step 1 shows the provider.
    if (row && this.isLink() && row['sourceUrl']) this.resolve(true);
  }

  // ---- field helpers ----

  str(key: string): string {
    const v = this.draft()[key];
    return v === null || v === undefined ? '' : String(v);
  }
  num(key: string): number | null {
    const v = this.draft()[key];
    return typeof v === 'number' ? v : null;
  }
  set(key: string, value: unknown): void {
    this.draft.update((d) => ({ ...d, [key]: value }));
    if (this.auto().has(key)) this.auto.update((s) => new Set([...s].filter((k) => k !== key)));
    this.error.set(null);
  }
  asset(key: string) {
    return this.assets.byId(this.draft()[key] as string | null | undefined) ?? null;
  }
  clock(seconds: number | null): string {
    return formatClock(seconds);
  }
  parse(value: string): number | null {
    return parseClock(value);
  }

  // ---- step 1: the source ----

  /** Every section, with the ones that cannot take the resolved link turned off. */
  readonly typeOptions = computed(() => {
    const src = this.resolved()?.sourceType;
    return (Object.keys(ADMIN_LIB) as AdminLibType[]).map((type) => {
      const accepts = TYPE_SOURCES[type];
      return { type, label: this.localeSvc.dict().lib[ADMIN_LIB[type].slug], off: !!src && !!accepts && !accepts.includes(src) };
    });
  });

  setType(type: AdminLibType): void {
    const wasLink = this.isLink();
    this.type.set(type);
    this.draft.update((d) => ({ ...d, type }));
    const nowLink = this.isLink();
    if (wasLink !== nowLink) this.resolved.set(null);
  }

  readonly compatible = computed(() => {
    const src = this.resolved()?.sourceType;
    const accepts = TYPE_SOURCES[this.type()];
    return !!src && !!accepts && accepts.includes(src);
  });

  onLinkInput(value: string): void {
    this.set('sourceUrl', value.trim());
    this.resolved.set(null);
    this.linkError.set(null);
  }

  /** Pasting is the main path: check at once, no extra click. */
  onLinkPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text')?.trim();
    if (!text) return;
    event.preventDefault();
    this.onLinkInput(text);
    this.resolve();
  }

  resolve(quiet = false): void {
    const url = this.str('sourceUrl');
    if (!HTTP_RE.test(url)) {
      if (!quiet) this.linkError.set(this.w().badLink);
      return;
    }
    const seq = ++this.resolveSeq;
    this.resolving.set(true);
    this.api
      .raw<AdminResolvedLink>('post', '/library/resolve', { url })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          if (seq !== this.resolveSeq) return;
          this.resolving.set(false);
          this.resolved.set(r);
          this.linkError.set(null);
          // A new item follows the link: a Spotify link pasted under Videos moves to the first section that takes it.
          if (this.isNew() && !this.compatible()) {
            const first = (Object.keys(TYPE_SOURCES) as AdminLibType[]).find((t) => TYPE_SOURCES[t]?.includes(r.sourceType));
            if (first) this.setType(first);
          }
        },
        error: (err: ApiError) => {
          if (seq !== this.resolveSeq) return;
          this.resolving.set(false);
          this.resolved.set(null);
          if (!quiet) this.linkError.set(err.code === 'UNSUPPORTED_PROVIDER' ? this.w().unsupported : (err.uiMessage ?? messageForProblem(err.code, null, this.localeSvc.locale())));
        },
      });
  }

  /** Fills empty fields from the provider (never overwrites the editor's own text). */
  private applyProvider(): void {
    const r = this.resolved();
    if (!r) return;
    const filled = new Set(this.auto());
    const d = { ...this.draft() };
    if (r.title && !String(d['titleAr'] ?? '').trim()) {
      d['titleAr'] = r.title;
      filled.add('titleAr');
    }
    if (r.durationSeconds && !d['durationSeconds']) {
      d['durationSeconds'] = r.durationSeconds;
      filled.add('durationSeconds');
    }
    this.draft.set(d);
    this.auto.set(filled);
    if (filled.size) this.filledFrom.set(this.providerName());
  }

  readonly extValid = computed(() => {
    const v = this.str('externalUrl');
    return !v || (LINK_RE.test(v) && !OWN_FILE_RE.test(v));
  });
  readonly extIsOwnFile = computed(() => OWN_FILE_RE.test(this.str('externalUrl')));

  onPicked(id: string | null): void {
    const p = this.picker();
    if (p) this.set(p.field, id);
    this.picker.set(null);
  }

  // ---- steps ----

  /** Step 1 is done when the source is usable; editing an untouched link counts as usable. */
  private readonly sourceOk = computed(() => {
    const t = this.type();
    if (this.isLink()) {
      const unchanged = !this.isNew() && this.str('sourceUrl') === String(this.original['sourceUrl'] ?? '') && !!this.original['embedUrl'];
      return this.compatible() || (unchanged && !this.resolved());
    }
    if (t === 'image') return !!this.draft()['coverAssetId'];
    return (!!this.draft()['fileAssetId'] || !!this.str('externalUrl')) && this.extValid();
  });
  private readonly detailsOk = computed(() => !!this.str('titleAr').trim() && (!this.isItem() || !!this.str('languageCode')));

  readonly stepValid = computed(() => (this.step() === 1 ? this.sourceOk() : this.detailsOk()));
  canGoTo(n: Step): boolean {
    if (n === 1) return true;
    if (n === 2) return this.sourceOk() || !this.isNew();
    return this.detailsOk() && (this.sourceOk() || !this.isNew());
  }
  next(): void {
    if (this.step() === 1) this.applyProvider();
    this.step.set((this.step() + 1) as Step);
  }
  prevStep(): Step {
    return Math.max(1, this.step() - 1) as Step;
  }

  // ---- review ----

  readonly checklist = computed(() => {
    const w = this.w();
    const items: { label: string; ok: boolean; optional?: boolean }[] = [
      { label: w.okTitle, ok: !!this.str('titleAr').trim() },
    ];
    if (this.isItem()) items.push({ label: w.okLang, ok: !!this.str('languageCode') });
    if (this.isLink()) items.push({ label: w.okLink, ok: this.sourceOk() });
    else if (this.type() === 'image') items.push({ label: w.okImage, ok: !!this.draft()['coverAssetId'] });
    else items.push({ label: w.okTarget, ok: this.sourceOk() });
    if (this.type() !== 'image') items.push({ label: w.okCover, ok: !!this.draft()['coverAssetId'] || (this.isLink() && !!this.resolved()?.artworkUrl), optional: true });
    items.push({ label: w.okDesc, ok: !!this.str('descriptionAr').trim(), optional: true });
    return items;
  });
  readonly publishReady = computed(() => this.checklist().every((c) => c.ok || c.optional));
  /** A draft only needs what the API's create schema requires. */
  readonly saveable = computed(() => this.detailsOk() && (!this.isLink() || !this.str('sourceUrl') || this.sourceOk()));

  readonly previewLang = computed(() => {
    const code = this.str('languageCode');
    return this.languages().find((l) => l.code === code)?.nativeName ?? null;
  });

  /** The card exactly as the public library will show it. */
  readonly previewRow = computed<LibraryFeedRow>(() => {
    const d = this.draft();
    const cover = this.asset('coverAssetId');
    const coverAsset = cover ? ({ id: cover.id, publicId: cover.publicId, kind: 'image', widthPx: cover.widthPx ?? null, heightPx: cover.heightPx ?? null, alt: cover.altAr ?? null, previewReady: true } as unknown as MediaAsset) : null;
    const common = { id: String(d['id'] ?? 'new'), slug: String(d['slug'] ?? ''), title: this.str('titleAr') || '—', description: this.str('descriptionAr') || null, coverAsset };
    if (!this.isItem()) {
      return { kind: 'document', ...common, type: this.type() as 'book' | 'file', author: this.str('authorAr') || null, languageCode: this.str('languageCode') || null, fileAsset: null, externalUrl: null, url: null, isExternal: false, sortOrder: 0 };
    }
    return {
      kind: 'item',
      ...common,
      type: this.type() as 'audio' | 'video' | 'podcast' | 'image',
      nativeTitle: this.str('nativeTitle') || null,
      languageCode: this.str('languageCode'),
      presenter: this.str('presenterAr') || null,
      series: this.str('seriesAr') || null,
      episodeNo: this.num('episodeNo'),
      durationSeconds: this.num('durationSeconds'),
      publishedOn: this.str('publishedOn') || null,
      sourceType: 'link',
      sourceUrl: null,
      // No embed in the preview: the play button would start a real player.
      embedUrl: null,
      isAvailable: true,
    };
  });

  // ---- save ----

  /**
   * The request body: the type's allowed keys only ('' → null); on edit, only
   * what changed. `mode`: 'publish' publishes, 'draft' saves unpublished,
   * 'keep' saves the publish checkbox as it stands (editing).
   */
  private body(mode: SaveMode): Draft {
    const keys = this.isItem() ? ITEM_KEYS : DOC_KEYS;
    const d: Draft = { ...this.draft(), type: this.type() };
    if (mode === 'publish') d['isPublished'] = true;
    if (mode === 'draft') d['isPublished'] = false;
    const out: Draft = {};
    for (const k of keys) {
      if (!(k in d)) continue;
      let v = d[k];
      if (v === '') v = null;
      if (k === 'isPublished' || k === 'isFeatured') v = !!v;
      if (!this.isNew()) {
        const raw = this.original[k];
        const before = k === 'isPublished' || k === 'isFeatured' ? !!raw : raw === '' || raw === undefined ? null : raw;
        if ((v ?? null) === before) continue;
      }
      out[k] = v;
    }
    if (this.type() === 'image') delete out['sourceUrl'];
    return out;
  }

  save(mode: SaveMode): void {
    if (this.saving()) return;
    const meta = ADMIN_LIB[this.type()];
    const body = this.body(mode);
    const id = this.draftId();
    if (id && !Object.keys(body).length) {
      this.finish();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const req = id ? this.api.update(meta.collection, id, body) : this.api.create(meta.collection, body);
    req.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.assets.refresh();
        this.toast.show(this.w().saved);
        this.finish();
      },
      error: (err: ApiError) => {
        this.saving.set(false);
        const field = (err.error as { field?: string } | null)?.field;
        this.error.set(err.uiMessage ?? messageForProblem(err.code, field, this.localeSvc.locale()));
        if (field === 'sourceUrl' || field === 'fileAssetId' || field === 'externalUrl' || field === 'coverAssetId') this.step.set(1);
      },
    });
  }

  private finish(): void {
    this.saving.set(false);
    this.saved.emit();
  }

  private dirty(): boolean {
    return JSON.stringify(this.draft()) !== JSON.stringify(this.original);
  }

  requestClose(): void {
    if (!this.saving() && this.dirty() && !confirm(this.w().confirmClose)) return;
    this.closed.emit();
  }

  /** Opens the public page of a saved entry with a fresh preview token. */
  preview(): void {
    const id = this.draftId();
    const slug = this.draftSlug();
    if (!id || !slug) return;
    const doc = !this.isItem();
    const tab = window.open('', '_blank');
    mintPreviewToken(this.api, doc ? 'library_documents' : 'library_items', id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = libraryPreviewHref(this.localeSvc.locale(), doc ? 'doc' : 'item', slug, res.token);
          if (tab) {
            tab.opener = null;
            tab.location.href = url;
          } else window.location.href = url;
        },
        error: (err: ApiError) => {
          tab?.close();
          this.toast.show(err.uiMessage ?? messageForProblem(err.code, null, this.localeSvc.locale()), true);
        },
      });
  }
}
