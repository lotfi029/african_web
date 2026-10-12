import { ChangeDetectionStrategy, Component, RESPONSE_INIT, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import type { GovSlug } from '../../core/nav-data';
import type { BodyHubResponse, HomePayload } from '../../core/api-types.public';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { MeetingRowComponent } from '../../shared/ui/meeting-row/meeting-row.component';
import { SideNavComponent, type SideNavEntry } from '../../shared/ui/side-nav/side-nav.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import { MemberCardComponent } from './member-card.component';
import { governanceSideNav } from './governance-nav';
import type { BodyHubResult } from './body-hub.resolver';

/**
 * Doc 52 §1.4 — `/:lang/governance/general-assembly`: a governance body's
 * hub. Its summary and optional cover, two cards leading to its members
 * and meetings pages (with counts), the intro, the first members and the
 * latest meetings. Generic over the body (route data `bodySlug`/`sub`),
 * so a board hub later (doc 52 D7) is one route and one nav node.
 */
@Component({
  selector: 'app-body-hub',
  imports: [RouterLink, EmptyStateComponent, ImgComponent, MeetingRowComponent, SideNavComponent, NotFoundComponent, MemberCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hub(); as h) {
      <div class="ph">
        <div class="wrap">
          <nav class="crumbs">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
            <span>{{ dict().nav.governance }}</span><span>/</span>
            <span>{{ h.body.name }}</span>
          </nav>
          <h1>{{ h.body.name }}</h1>
          <p>{{ h.body.description ?? dict().govPage.lede }}</p>
        </div>
      </div>
      <div class="wrap wrap-pad">
        <div class="page">
          <aside class="gov-rail">
            <app-side-nav [entries]="sideNavEntries()" [ariaLabel]="dict().govPage.rail" />
          </aside>
          <div class="hub">
            @if (h.body.coverAsset; as cover) {
              <div class="hub-cover">
                <app-img [publicId]="cover.publicId" [alt]="cover.alt ?? h.body.name" [width]="cover.widthPx" [height]="cover.heightPx" sizes="(min-width: 1000px) 760px, 100vw" kind="news" [priority]="true" />
              </div>
            }
            <div class="hub-cards">
              <a class="hub-card" [routerLink]="['/', locale(), 'governance', membersSub()]">
                <b>{{ dict().gov[membersSub()] }}</b>
                <span class="n">{{ h.counts.members || dict().govPage.soon }}</span>
              </a>
              <a class="hub-card" [routerLink]="['/', locale(), 'governance', meetingsSub()]">
                <b>{{ dict().gov[meetingsSub()] }}</b>
                <span class="n">{{ h.counts.meetings || dict().govPage.soon }}</span>
              </a>
            </div>
            @if (h.body.intro) {
              <div class="prose hub-intro" [innerHTML]="h.body.intro"></div>
            }
            @if (h.members.length) {
              <section class="hub-sec">
                <div class="hub-sec-h">
                  <h2 class="h2 h2-compact">{{ dict().govPage.membersT }}</h2>
                  <a [routerLink]="['/', locale(), 'governance', membersSub()]">{{ dict().govPage.viewAll }} <span aria-hidden="true">→</span></a>
                </div>
                <div class="mem-grid">
                  @for (m of h.members; track m.id) {
                    <app-member-card [member]="m" [sub]="membersSub()" />
                  }
                </div>
              </section>
            }
            @if (h.meetings.length) {
              <section class="hub-sec">
                <div class="hub-sec-h">
                  <h2 class="h2 h2-compact">{{ dict().govPage.latestMeetings }}</h2>
                  <a [routerLink]="['/', locale(), 'governance', meetingsSub()]">{{ dict().govPage.viewAll }} <span aria-hidden="true">→</span></a>
                </div>
                @for (mt of h.meetings; track mt.id) {
                  <app-meeting-row [meeting]="mt" [sub]="meetingsSub()" />
                }
              </section>
            }
          </div>
        </div>
      </div>
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().govPage.hubError" />
      </div>
    }
  `,
})
export class BodyHubComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly data = toSignal(this.route.data);
  private readonly result = computed(() => this.data()?.['result'] as BodyHubResult | undefined);
  private readonly home = computed(() => this.data()?.['home'] as HomePayload | null | undefined);
  /** The hub's own route segment (`general-assembly`). */
  readonly hubSub = computed(() => (this.data()?.['sub'] as GovSlug | undefined) ?? 'general-assembly');
  private readonly bodySlug = computed(() => (this.data()?.['bodySlug'] as 'assembly' | 'board' | undefined) ?? 'assembly');
  readonly membersSub = computed(() => `${this.bodySlug()}-members` as GovSlug);
  readonly meetingsSub = computed(() => `${this.bodySlug()}-meetings` as GovSlug);

  readonly hub = computed<BodyHubResponse | null>(() => {
    const r = this.result();
    return r && 'hub' in r ? r.hub : null;
  });
  readonly notFound = computed(() => {
    const r = this.result();
    return !!r && 'notFound' in r;
  });
  readonly failed = computed(() => {
    const r = this.result();
    return !!r && 'error' in r;
  });
  readonly sideNavEntries = computed<SideNavEntry[]>(() => governanceSideNav(this.dict(), this.locale(), this.home()?.governance));

  constructor() {
    effect(() => {
      const h = this.hub();
      const failed = this.failed();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!h) return;
        this.seo.set({
          title: `${h.body.name} — ${dict.short}`,
          description: h.body.description ?? dict.govPage.lede,
          path: `/governance/${this.hubSub()}`,
          locale,
          image: h.body.coverAsset ? `${environment.siteOrigin}/files/${h.body.coverAsset.publicId}/full` : undefined,
        });
      });
    });
  }
}
