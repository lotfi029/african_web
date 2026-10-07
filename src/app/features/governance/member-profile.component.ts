import { ChangeDetectionStrategy, Component, RESPONSE_INIT, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../../core/locale.service';
import { SeoService } from '../../core/seo.service';
import { MEMBER_PAGE_OF, memberInitial, telHref } from '../../core/member';
import { hubOf, type GovSlug } from '../../core/nav-data';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { NotFoundComponent } from '../not-found/not-found.component';
import type { BodyMemberDetail } from '../../core/api-types.public';
import type { MemberProfileResult } from './member-profile.resolver';

/**
 * Doc 50 §3.3 — `/:lang/governance/{board,assembly}-members/:id`, after
 * ta3lom's leader-detail page: name and job title, then the biography with
 * an aside (portrait or initial, the body linking back to its members,
 * term, phone and email). The aside comes first in the DOM, so on phones
 * the portrait leads; from 760px it sits beside the text.
 */
@Component({
  selector: 'app-member-profile',
  imports: [RouterLink, EmptyStateComponent, ImgComponent, IconComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (member(); as m) {
      <div class="ph">
        <div class="wrap">
          <nav class="crumbs">
            <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span>
            <span>{{ dict().nav.governance }}</span><span>/</span>
            @if (hub(); as hub) {
              <!-- Doc 52 §1.4: an assembly member sits under the assembly's hub. -->
              <a [routerLink]="['/', locale(), 'governance', hub]">{{ dict().gov[hub] }}</a><span>/</span>
            }
            <a [routerLink]="['/', locale(), 'governance', sub()]">{{ dict().gov[sub()] }}</a><span>/</span>
            <span>{{ m.name }}</span>
          </nav>
          <h1>{{ m.name }}</h1>
          <p class="mem-ph-role">{{ m.role }}</p>
        </div>
      </div>
      <div class="wrap wrap-pad">
        @if (isPreview()) {
          <p class="preview-note" role="note">{{ dict().member.previewNote }}</p>
        }
        <div class="mem-profile">
          <aside class="mem-aside">
            <span class="mem-av" [class.ini]="!m.photoAsset">
              @if (m.photoAsset; as photo) {
                <app-img [publicId]="photo.publicId" [alt]="photo.alt ?? m.name" [width]="photo.widthPx" [height]="photo.heightPx" sizes="160px" kind="person" [priority]="true" />
              } @else {
                <span aria-hidden="true">{{ initial() }}</span>
              }
            </span>
            <dl>
              <div>
                <dt>{{ dict().member.bodyT }}</dt>
                <dd><a [routerLink]="['/', locale(), 'governance', sub()]">{{ m.governanceBody.name }}</a></dd>
              </div>
              @if (m.termFromYear) {
                <div>
                  <dt>{{ dict().member.termT }}</dt>
                  <dd>{{ m.termFromYear }}</dd>
                </div>
              }
            </dl>
            @if (m.phone || m.email) {
              <ul class="mem-contact" [attr.aria-label]="dict().member.contactT">
                @if (m.phone; as phone) {
                  <li>
                    <a [href]="tel()" dir="ltr"><app-icon name="phone" aria-hidden="true" /><span class="sr">{{ dict().member.phone }}: </span>{{ phone }}</a>
                  </li>
                }
                @if (m.email; as email) {
                  <li>
                    <a [href]="'mailto:' + email" dir="ltr"><app-icon name="mail" aria-hidden="true" /><span class="sr">{{ dict().member.email }}: </span>{{ email }}</a>
                  </li>
                }
              </ul>
            }
          </aside>
          <div class="mem-main">
            @if (m.body) {
              <div class="prose" [innerHTML]="m.body"></div>
            } @else if (m.brief) {
              <p class="mem-lead">{{ m.brief }}</p>
            } @else {
              <!-- Doc 52 §2: every member has a page now, many with no bio yet —
                   one short neutral line rather than an empty-state block. -->
              <p class="mem-nobio">{{ dict().member.noBio }}</p>
            }
          </div>
        </div>
      </div>
    } @else if (notFound()) {
      <app-not-found />
    } @else if (failed()) {
      <div class="wrap state-pad">
        <app-empty-state [title]="dict().member.error" />
      </div>
    }
  `,
})
export class MemberProfileComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly localeSvc = inject(LocaleService);
  private readonly seo = inject(SeoService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  private readonly result = toSignal(this.route.data.pipe(map((d) => d['result'] as MemberProfileResult)));
  readonly isPreview = toSignal(this.route.queryParamMap.pipe(map((q) => !!q.get('preview'))), { initialValue: false });

  readonly member = computed<BodyMemberDetail | null>(() => {
    const r = this.result();
    return r && 'member' in r ? r.member : null;
  });
  readonly notFound = computed(() => {
    const r = this.result();
    return !!r && 'notFound' in r;
  });
  readonly failed = computed(() => {
    const r = this.result();
    return !!r && 'error' in r;
  });
  readonly sub = computed(() => MEMBER_PAGE_OF[this.member()?.governanceBody.slug ?? 'board']);
  readonly hub = computed(() => hubOf(this.sub() as GovSlug));
  readonly initial = computed(() => memberInitial(this.member()?.name ?? ''));
  readonly tel = computed(() => telHref(this.member()?.phone ?? ''));

  constructor() {
    effect(() => {
      const m = this.member();
      const failed = this.failed();
      const preview = this.isPreview();
      const dict = this.dict();
      const locale = this.locale();
      untracked(() => {
        if (failed && this.responseInit) this.responseInit.status = 200;
        if (!m) return;
        const path = `/governance/${this.sub()}/${m.id}`;
        const image = m.photoAsset ? `${environment.siteOrigin}/files/${m.photoAsset.publicId}/full` : undefined;
        this.seo.set({
          title: `${m.name} — ${m.role}`,
          description: m.brief ?? `${m.role} — ${m.governanceBody.name}`,
          path,
          locale,
          image,
          robots: preview ? 'noindex' : undefined,
          jsonLd: personLd(m, `${environment.siteOrigin}/${locale}${path}`, image, dict.name),
        });
      });
    });
  }
}

/** Doc 50 §3.3: the member as schema.org Person. */
export function personLd(m: BodyMemberDetail, url: string, image: string | undefined, siteName: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: m.name,
    jobTitle: m.role,
    ...(image ? { image } : {}),
    ...(m.brief ? { description: m.brief } : {}),
    url,
    worksFor: { '@type': 'Organization', name: siteName },
  };
}
