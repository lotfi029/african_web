import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { matchesSearch } from '../../core/text-search';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { PageLoadingService } from '../../core/page-loading.service';
import { MEMBER_BODY_SLUGS, MEETING_BODY_SLUGS, DOCUMENT_CATEGORY_SLUGS, hubOf, type GovSlug } from '../../core/nav-data';
import { governanceSideNav } from './governance-nav';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import { SideNavComponent, type SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { MemberCardComponent } from './member-card.component';
import { MeetingRowComponent } from '../../shared/ui/meeting-row/meeting-row.component';
import { formatBytes, formatDate as formatDateFor } from '../../core/format';
import { messageFor } from '../../core/error-messages';
import type { ApiError } from '../../core/interceptors/error.interceptor';
import type {
  DocCategoryLayout,
  DocumentsResponse,
  GovDocCategorySlug,
  GovDocument,
  HomePayload,
  Meeting,
  MeetingDetailResponse,
  MeetingsResponse,
  MembersResponse,
} from '../../core/api-types.public';

// Ad-hoc local shapes replaced with the hand-extended, contract-checked
// ones from api-types.public.ts (plan C0) — MembersResponse,
// MeetingsResponse, DocumentsResponse and MeetingDetailResponse now carry
// total/page/limit (plan C7), and MeetingsResponse's items carry
// `hasMinutes` (plan C4) instead of the always-null-on-this-route
// `minutesAsset` this file used to read.

type Loaded =
  | { kind: 'members'; data: MembersResponse }
  | { kind: 'meetings'; data: MeetingsResponse }
  | { kind: 'meeting-detail'; data: MeetingDetailResponse }
  | { kind: 'documents'; data: DocumentsResponse }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'not-found' };

export interface DocumentGroup {
  /** `year` for a by_year group ('' for undated), '*' for the single by_order list. */
  year: string;
  heading: string | null;
  documents: GovDocument[];
}

/**
 * Doc 52 §1.5: by_year → one group per year, newest first, documents with
 * no year last under `noYearLabel`; the API already orders each year by
 * sort order. by_order → a single group with no heading.
 */
export function groupDocuments(documents: GovDocument[], layout: DocCategoryLayout, noYearLabel: string): DocumentGroup[] {
  if (layout !== 'by_year') return [{ year: '*', heading: null, documents }];
  const byYear = new Map<string, GovDocument[]>();
  for (const doc of documents) {
    const year = doc.year ?? '';
    byYear.set(year, [...(byYear.get(year) ?? []), doc]);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : b.localeCompare(a)))
    .map(([year, docs]) => ({ year, heading: year || noYearLabel, documents: docs }));
}

/** Plan §7.2: the head chip's "last updated" year — the newest `year` or `effectiveOn` year, or null when no document has either. */
export function latestDocumentYear(documents: GovDocument[]): number | null {
  let latest: number | null = null;
  for (const doc of documents) {
    for (const y of [doc.year, doc.effectiveOn?.slice(0, 4)]) {
      const n = y ? parseInt(y, 10) : NaN;
      if (!Number.isNaN(n) && (latest === null || n > latest)) latest = n;
    }
  }
  return latest;
}

@Component({
  selector: 'app-governance',
  imports: [EmptyStateComponent, NotFoundComponent, SideNavComponent, ImgComponent, IconComponent, RouterLink, NgTemplateOutlet, MemberCardComponent, MeetingRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loaded().kind === 'not-found') {
      <!-- Review W3: an unknown sub-page or a missing meeting is the real
           not-found page, which sets the SSR response to 404. -->
      <app-not-found />
    } @else {
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
          @if (hubOf(sub()); as hub) {
            <!-- Doc 52 §1.4: the assembly's pages sit under its hub. -->
            <a [routerLink]="['/', locale(), 'governance', hub]">{{ dict().gov[hub] }}</a><span>/</span>
          }
          @if (loaded().kind === 'meeting-detail') {
            <a [routerLink]="['/', locale(), 'governance', sub()]">{{ dict().gov[sub()] }}</a><span>/</span>
            <span>{{ pageHeading() }}</span>
          } @else {
            <span>{{ dict().gov[sub()] }}</span>
          }
        </nav>
        <h1>{{ pageHeading() }}</h1>
        <p>{{ pageLede() }}</p>
        @if (docChips(); as chips) {
          <ul class="ph-chips">
            <li>{{ dict().govPage.docCount }}: <b>{{ chips.count }}</b></li>
            @if (chips.year) {
              <li>{{ dict().govPage.lastUpdate }}: <b>{{ chips.year }}</b></li>
            }
            <li>{{ dict().govPage.pdfFormat }}</li>
          </ul>
        }
      </div>
    </div>
    <div class="wrap wrap-pad">
      <div class="page">
        <!-- One grid cell for the rail and the licence line. The licence <p>
             used to be its own child of the two-column .page grid, so it took
             the content column and pushed the content into the narrow rail
             column on the next row (documents squeezed to ~190px). -->
        <aside class="gov-rail">
          <app-side-nav [entries]="sideNavEntries()" [ariaLabel]="dict().govPage.rail" />
          @if (licenceNo(); as lic) {
            <p class="side-lic"><span>{{ dict().govPage.licNo }}</span><span class="lic-n">{{ lic }}</span></p>
          }
        </aside>
        <div class="gov-main" [class.is-busy]="busy()" [attr.aria-busy]="busy()">
          @switch (loaded().kind) {
            @case ('members') {
              @let d = asMembers(loaded());
              <p class="lede gov-lede">{{ d.body.description }}</p>
              @if (!d.members.length) {
                <app-empty-state [title]="dict().govPage.noMembers" />
              } @else {
                <!-- Doc 50 §3.2: member cards (photo or initial, brief, contact, profile link). -->
                <div class="mem-grid">
                  @for (m of d.members; track m.id) {
                    <app-member-card [member]="m" [sub]="sub()" />
                  }
                </div>
              }
            }
            @case ('meetings') {
              @let d = asMeetings(loaded());
              <p class="lede gov-lede">{{ d.body.description }}</p>
              @if (!d.meetings.length) {
                <app-empty-state [title]="dict().govPage.noMeetings" />
              } @else {
                @for (mt of d.meetings; track mt.id) {
                  <app-meeting-row [meeting]="mt" [sub]="sub()" />
                }
              }
            }
            @case ('meeting-detail') {
              @let d = asMeetingDetail(loaded());
              <div class="kv">
                <div><b>{{ d.meeting.attendeesCount }}/{{ d.meeting.totalMembers }}</b>{{ dict().govPage.attend }}</div>
                <div><b>{{ quorumPct(d.meeting) }}%</b>{{ dict().govPage.quorum }}</div>
              </div>
              @if (d.meeting.resolutions) {
                <div class="prose" [innerHTML]="d.meeting.resolutions"></div>
              }
              @if (d.meeting.minutesAsset; as asset) {
                <p class="mt-16"><a class="doc dl" [href]="pdfUrl(asset.publicId)">{{ dict().govPage.dlPdf }}</a></p>
              }
              @if (d.attachments.length) {
                <div class="atts mt-16">
                  @for (att of d.attachments; track att.id) {
                    <div class="att">
                      <!-- .atts is a 2-col grid below 640px, 3-col from
                           640px up (components.css) — one tier short of
                           <app-img>'s card-grid default, which adds a
                           4th column at 980px this layout never does. -->
                      <!-- Doc 46 C2: a PDF shows its first-page preview once there is
                           one, otherwise the pdf placeholder — never a
                           request for a variant that doesn't exist. -->
                      <span class="pv" [class.pv-pdf]="att.asset.kind === 'pdf'"><app-img [publicId]="att.asset.previewReady ? att.asset.publicId : null" [alt]="att.asset.alt ?? ''" [width]="att.asset.widthPx" [height]="att.asset.heightPx" sizes="(min-width: 640px) 33vw, 50vw" [kind]="att.asset.kind === 'pdf' ? 'pdf' : 'generic'" /></span>
                      @if (att.caption) {
                        <span class="in"><b>{{ att.caption }}</b></span>
                      }
                    </div>
                  }
                </div>
              }
            }
            @case ('documents') {
              @let d = asDocuments(loaded());
              @if (!d.documents.length) {
                <app-empty-state [title]="dict().govPage.noDocs" />
              } @else {
                @if (hasPendingDocuments(d.documents)) {
                  <p class="text-muted-sm gov-docs-note">{{ dict().govPage.pendingNote }}</p>
                }
                <input
                  type="search"
                  class="gov-q"
                  [placeholder]="searchPlaceholder(d.category.name)"
                  [attr.aria-label]="dict().govPage.searchDocs"
                  [value]="query()"
                  (input)="query.set($any($event.target).value)"
                />
                @let shown = filterDocuments(d.documents, query());
                @if (!shown.length) {
                  <app-empty-state [title]="dict().govPage.noMatch" />
                } @else if (d.category.layout === 'by_year') {
                  <!-- W6 (design B): document cards. A by_year category keeps
                       its year groups, newest first, undated last, each with
                       its count and its own grid of cards. -->
                  @for (group of documentGroups(d, shown); track group.year) {
                    <div class="doc-yr-grp">
                      <div class="doc-yr">
                        <h2>{{ group.heading }}</h2>
                        <span>{{ countLabel(group.documents.length) }}</span>
                      </div>
                      <div class="doc-cards">
                        @for (doc of group.documents; track doc.id) {
                          <ng-container *ngTemplateOutlet="docCard; context: { $implicit: doc, category: d.category.name }" />
                        }
                      </div>
                    </div>
                  }
                } @else {
                  <!-- A by_order category is one grid, in the register's order. -->
                  <div class="doc-cards">
                    @for (doc of shown; track doc.id) {
                      <ng-container *ngTemplateOutlet="docCard; context: { $implicit: doc, category: d.category.name }" />
                    }
                  </div>
                }
              }
              <ng-template #docCard let-doc let-category="category">
                <article class="doc-card" [class.pending]="!doc.asset">
                  <div class="doc-card-cover" aria-hidden="true">
                    @if (doc.asset; as asset) {
                      <!-- The PDF's first page once its preview exists; the
                           PDF placeholder tile until then. -->
                      <app-img
                        [publicId]="asset.previewReady ? asset.publicId : null"
                        alt=""
                        kind="pdf"
                        [width]="asset.widthPx"
                        [height]="asset.heightPx"
                        sizes="(min-width: 900px) 200px, 45vw"
                      />
                    } @else {
                      <!-- A4 (docs/39 P1 item 4): a pending document stays in
                           the register — hasPendingDocuments() says so once above. -->
                      <span class="doc-card-ic"><app-icon name="doc" /></span>
                    }
                  </div>
                  <div class="doc-card-body">
                    <span class="doc-card-tag">{{ category }}</span>
                    <h3 class="doc-card-title">{{ doc.title }}</h3>
                    <span class="doc-card-meta">{{ docMeta(doc) }}</span>
                    @if (doc.asset; as asset) {
                      <div class="doc-card-actions">
                        <a class="btn btn-ghost sm" [href]="viewUrl(asset.publicId)" target="_blank" rel="noopener">
                          {{ dict().govPage.view }}<span class="sr"> — {{ doc.title }} {{ dict().govPage.newWindow }}</span>
                        </a>
                        <a class="btn sm doc-dl" [href]="downloadUrl(asset.publicId, doc.title)">
                          {{ dict().govPage.download }} <span aria-hidden="true">↓</span><span class="sr"> — {{ doc.title }}</span>
                        </a>
                      </div>
                    }
                  </div>
                </article>
              </ng-template>
              <div class="mt-40">
                <h2 class="h2 h2-compact">{{ dict().govPage.articlesT }}</h2>
                <app-empty-state [title]="dict().govPage.noArticles" />
              </div>
            }
            @case ('error') {
              <app-empty-state [title]="asError(loaded())" />
            }
            @default {
              <p>…</p>
            }
          }
        </div>
      </div>
    </div>
    }
  `,
})
export class GovernanceComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pageLoading = inject(PageLoadingService);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  // A1: locale-bound so the template's `formatDate(...)` calls read Arabic
  // month names (Latin digits, `ar-u-nu-latn`) on `/ar` instead of English.
  readonly formatDate = (iso: string | null | undefined) => formatDateFor(iso, this.localeSvc.locale());
  readonly formatBytes = formatBytes;

  // FR-V-08: the licence number reached the footer but not here. Resolved
  // once per shell activation (plan W2-3) — same `home` key footer.component.ts
  // and gate.component.ts read, visible here via `paramsInheritanceStrategy:
  // 'always'` since this is a routed descendant of `:lang`.
  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly licenceNo = computed(() => this.home()?.settings.licenceNo ?? null);

  readonly sub = toSignal(this.route.paramMap.pipe(map((p) => (p.get('sub') as GovSlug) ?? 'governance')), {
    initialValue: 'governance' as GovSlug,
  });
  readonly meetingId = toSignal(this.route.paramMap.pipe(map((p) => p.get('id'))), { initialValue: null as string | null });
  /** Review W3: forwarded to GET /governance/meetings/:id (FR-G-05), like the other detail pages; makes the page noindex. */
  readonly preview = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('preview'))), { initialValue: null as string | null });

  readonly loaded = signal<Loaded>({ kind: 'loading' });

  /** Plan §7.2: the documents page's title filter. */
  readonly query = signal('');
  private querySub: GovSlug | null = null;

  /** Plan §7.2: the head chips under the lede — documents pages only. */
  readonly docChips = computed(() => {
    const l = this.loaded();
    if (l.kind !== 'documents' || !l.data.documents.length) return null;
    return { count: l.data.documents.length, year: latestDocumentYear(l.data.documents) };
  });

  // Plan L3: a single `<h1>{{ dict().gov[sub()] }}` used to serve every
  // case including meeting-detail, so the meeting's own title was never
  // a heading anywhere on the page — even though the SEO title (setSeo,
  // below) already used it. The breadcrumb above gets the same third
  // level pointing back to the list.
  readonly pageHeading = computed(() => {
    const l = this.loaded();
    return l.kind === 'meeting-detail' ? l.data.meeting.title : this.dict().gov[this.sub()];
  });

  // Plan L3: the lede below the heading used to be the list page's generic
  // dict().govPage.lede unconditionally, even on the meeting-detail branch
  // — the one place a meeting's own summary was already known and already
  // preferred by the SEO description a few lines below (:319,
  // `data.meeting.summary ?? dict.govPage.lede`). Same fallback, same place.
  readonly pageLede = computed(() => {
    const l = this.loaded();
    return l.kind === 'meeting-detail' ? (l.data.meeting.summary ?? this.dict().govPage.lede) : this.dict().govPage.lede;
  });

  // FR-V-07 (plan C2): SideNavEntry.count has been rendered by
  // side-nav.component.ts since it was added, with nothing populating it
  // — /home's governance summary supplies all eight counts these pages
  // need (four document categories, two member bodies, two meeting
  // bodies), matching GOVERNANCE_PAGES's eight slugs exactly.
  readonly sideNavEntries = computed<SideNavEntry[]>(() => governanceSideNav(this.dict(), this.locale(), this.home()?.governance));

  constructor() {
    effect(() => {
      const sub = this.sub();
      const id = this.meetingId();
      const preview = this.preview();
      untracked(() => {
        // A search typed on one category shouldn't carry over to the next.
        if (sub !== this.querySub) this.query.set('');
        this.querySub = sub;
        this.load(sub, id, preview);
      });
    });
    // Leaving governance mid-load must not leave the shell's bar running.
    this.destroyRef.onDestroy(() => this.pageLoading.busy.set(false));
  }

  /** True while a sub-page is loading over the previous one's content. */
  readonly busy = signal(false);

  // Mirrored to the shell's route bar: the router has already finished by
  // the time this fetch starts, so its own events never show the bar.
  private setBusy(value: boolean): void {
    this.busy.set(value);
    this.pageLoading.busy.set(value);
  }

  private load(sub: GovSlug, meetingId: string | null, preview: string | null = null): void {
    // Keep the previous page on screen (dimmed) while the next one loads,
    // instead of blanking to "…" — the blank flash made every rail/menu
    // click feel like the page broke. First load and error states still
    // show the loading placeholder.
    const k = this.loaded().kind;
    if (k === 'loading' || k === 'error' || k === 'not-found') this.loaded.set({ kind: 'loading' });
    else this.setBusy(true);

    // This component is reused (not destroyed) across every /governance/:sub
    // route on the same config, so a slower response for a sub-page the
    // visitor has since navigated away from can still land after a faster
    // one for the current page — takeUntilDestroyed only guards the
    // destroy case, not a mid-flight param change (H3). Each handler below
    // re-checks that its own (sub, meetingId) still match the current
    // route before writing `loaded()`, so a superseded response is simply
    // dropped rather than overwriting the right page with the wrong data.

    if (MEMBER_BODY_SLUGS[sub]) {
      const bodySlug = MEMBER_BODY_SLUGS[sub];
      this.api
        .get<MembersResponse>(`/governance/bodies/${bodySlug}/members`)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (data) => {
            if (sub !== this.sub() || meetingId !== this.meetingId()) return;
            this.done({ kind: 'members', data });
          },
          error: (err: ApiError) => {
            if (sub !== this.sub() || meetingId !== this.meetingId()) return;
            this.setLoadError(err);
          },
        });
      this.setSeo(sub);
      return;
    }

    if (MEETING_BODY_SLUGS[sub]) {
      if (meetingId) {
        // Own SEO once the meeting loads (plan W1-3/W4-2) — this route
        // previously had none of its own at all, only ever inheriting
        // whatever the list page last set.
        this.api
          .get<MeetingDetailResponse>(`/governance/meetings/${encodeURIComponent(meetingId)}`, { preview: preview ?? undefined })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (data) => {
              if (sub !== this.sub() || meetingId !== this.meetingId()) return;
              this.done({ kind: 'meeting-detail', data });
              const dict = this.dict();
              this.seo.set({
                title: `${data.meeting.title} — ${dict.short}`,
                description: data.meeting.summary ?? dict.govPage.lede,
                path: `/governance/${sub}/${meetingId}`,
                locale: this.locale(),
                robots: preview ? 'noindex' : undefined,
              });
            },
            error: (err: ApiError) => {
              if (sub !== this.sub() || meetingId !== this.meetingId()) return;
              // Review W3: no such meeting (or an unpublished one without a
              // valid preview token, or an id that isn't one at all) is a
              // real 404; any other failure stays a 200 error state.
              if (err.status === 404 || err.status === 400) this.done({ kind: 'not-found' });
              else this.setLoadError(err);
            },
          });
      } else {
        const bodySlug = MEETING_BODY_SLUGS[sub];
        this.api
          .get<MeetingsResponse>(`/governance/bodies/${bodySlug}/meetings`)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (data) => {
              if (sub !== this.sub() || meetingId !== this.meetingId()) return;
              this.done({ kind: 'meetings', data });
            },
            error: (err: ApiError) => {
              if (sub !== this.sub() || meetingId !== this.meetingId()) return;
              this.setLoadError(err);
            },
          });
        this.setSeo(sub);
      }
      return;
    }

    if (DOCUMENT_CATEGORY_SLUGS.has(sub)) {
      this.api
        .get<DocumentsResponse>(`/governance/documents/${sub}`)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (data) => {
            if (sub !== this.sub() || meetingId !== this.meetingId()) return;
            this.done({ kind: 'documents', data });
          },
          error: (err: ApiError) => {
            if (sub !== this.sub() || meetingId !== this.meetingId()) return;
            this.setLoadError(err);
          },
        });
      this.setSeo(sub);
      return;
    }

    this.done({ kind: 'not-found' });
  }

  private done(next: Loaded): void {
    this.setBusy(false);
    this.loaded.set(next);
  }

  // Every failure lands here rather than leaving `loaded()` stuck at
  // `{kind:'loading'}` forever (plan W0-2) — the previous behaviour on any
  // 4xx/5xx from these five endpoints.
  private setLoadError(err: ApiError): void {
    this.done({ kind: 'error', message: err.uiMessage ?? messageFor(undefined, this.locale()) });
  }

  private setSeo(sub: GovSlug): void {
    const dict = this.dict();
    this.seo.set({ title: `${dict.gov[sub]} — ${dict.short}`, description: dict.govPage.lede, path: `/governance/${sub}`, locale: this.locale() });
  }

  quorumPct(meeting: Meeting): number {
    return meeting.totalMembers ? Math.round((meeting.attendeesCount / meeting.totalMembers) * 100) : 0;
  }

  // Not ApiService.fileUrl(id, 'full'): for a PDF that is the WebP preview of
  // page 1, so «عرض» opened a picture and «تحميل PDF» downloaded an image.
  /** The PDF itself, shown in the browser's viewer (files.controller.ts `?inline=1`). */
  viewUrl(publicId: string): string {
    return `/files/${publicId}?inline=1`;
  }

  /** The PDF itself; a PDF downloads by default. */
  pdfUrl(publicId: string): string {
    return `/files/${publicId}`;
  }


  asMembers(l: Loaded): MembersResponse {
    return (l as { kind: 'members'; data: MembersResponse }).data;
  }
  asMeetings(l: Loaded): MeetingsResponse {
    return (l as { kind: 'meetings'; data: MeetingsResponse }).data;
  }
  asMeetingDetail(l: Loaded): MeetingDetailResponse {
    return (l as { kind: 'meeting-detail'; data: MeetingDetailResponse }).data;
  }
  asDocuments(l: Loaded): DocumentsResponse {
    return (l as { kind: 'documents'; data: DocumentsResponse }).data;
  }
  /** Doc 52 §1.4: the hub page a governance page sits under (assembly members/meetings → general-assembly), or null. */
  hubOf(sub: GovSlug): GovSlug | null {
    return hubOf(sub);
  }

  /** Doc 52 §1.5: a by_year category's documents grouped by year, newest first, undated last; one ungrouped list otherwise. */
  documentGroups(d: DocumentsResponse, documents: GovDocument[] = d.documents): DocumentGroup[] {
    return groupDocuments(documents, d.category.layout, this.dict().govPage.noYear);
  }

  /** Title search with the same Arabic folding (أ/إ/آ→ا, ة→ه…) as the API's own search. */
  filterDocuments(documents: GovDocument[], query: string): GovDocument[] {
    return query.trim() ? documents.filter((doc) => matchesSearch(doc.title, query)) : documents;
  }

  /** A row's meta line: date (or year/version) · size, skipping whichever is missing. */
  docMeta(doc: GovDocument): string {
    const when = doc.effectiveOn ? this.formatDate(doc.effectiveOn) : (doc.year ?? doc.version ?? '');
    return [when, doc.asset ? formatBytes(doc.asset.sizeBytes) : ''].filter(Boolean).join(' · ');
  }

  /** Same attachment link the licensing page uses (`?download=1&name=`, doc 45 §E2). */
  downloadUrl(publicId: string, title: string): string {
    return `/files/${publicId}?download=1&name=${encodeURIComponent(title)}`;
  }

  // A4: one notice above the whole list, rather than the "قريباً" every
  // pending row used to carry on its own.
  /**
   * W6: the count under a year heading. Arabic takes the plural «وثائق»
   * for 3–10 and the singular «وثيقة» otherwise (as the prototype does);
   * English is singular for 1 only.
   */
  countLabel(n: number): string {
    const g = this.dict().govPage;
    const plural = this.locale() === 'ar' ? n > 2 && n < 11 : n !== 1;
    return `${n} ${plural ? g.docMany : g.docOne}`;
  }

  /** W6: «ابحث في السياسات…» — the category's own name in the search box. */
  searchPlaceholder(category: string): string {
    return this.dict().govPage.searchIn.replace('{name}', category);
  }

  hasPendingDocuments(documents: GovDocument[]): boolean {
    return documents.some((d) => !d.asset);
  }
  asError(l: Loaded): string {
    return (l as { kind: 'error'; message: string }).message;
  }
}
