import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LocaleService } from '../../../core/locale.service';
import { ApiService } from '../../../core/api.service';
import { SeoService } from '../../../core/seo.service';
import { formatDate } from '../../../core/format';
import type { HomePayload, PublicLicence } from '../../../core/api-types.public';
import { SideNavComponent } from '../../../shared/ui/side-nav/side-nav.component';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { DialogComponent } from '../../../shared/ui/dialog/dialog.component';
import { governanceSideNav } from '../governance-nav';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; licences: PublicLicence[] };

/** `/files/:publicId?download=1&name=<title>` — the API sends it as an
 * attachment for PDFs and images alike and sanitises the name (doc 45 §E2),
 * so this is a plain link; no blob-fetch workaround. */
export function licenceDownloadUrl(licence: PublicLicence): string | null {
  if (!licence.asset) return null;
  return `/files/${licence.asset.publicId}?download=1&name=${encodeURIComponent(licence.title)}`;
}

/** Doc 50 §4: a licence with an expiry date is valid through that day, expired after it; no date = no status shown. */
export function licenceStatus(expiresOn: string | null | undefined, today: string = new Date().toISOString().slice(0, 10)): 'valid' | 'expired' | null {
  if (!expiresOn) return null;
  return expiresOn.slice(0, 10) >= today ? 'valid' : 'expired';
}

/**
 * Doc 46 F1: `/:lang/governance/licensing`. ta3lom.sa's licensing page, in
 * darafrica's pieces: the `.ph` page head, the governance side nav, a band
 * for the primary licence with its number as the headline, then every
 * published licence as a card with View and Download.
 */
@Component({
  selector: 'app-licensing',
  imports: [RouterLink, SideNavComponent, ImgComponent, IconComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './licensing.component.css',
  template: `
    <div class="ph">
      <div class="wrap">
        <nav class="crumbs" [attr.aria-label]="dict().nav.home">
          <a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span>/</span><span>{{ dict().nav.governance }}</span><span>/</span><span>{{ l().title }}</span>
        </nav>
        <h1>{{ l().title }}</h1>
        <p>{{ l().lede }}</p>
      </div>
    </div>
    <div class="wrap wrap-pad">
      <div class="page">
        <!-- The same rail block as the other governance pages (sticky, scrolls on its own). -->
        <aside class="gov-rail">
          <app-side-nav [entries]="sideNav()" [ariaLabel]="dict().govPage.rail" />
        </aside>
        <div>
          @switch (state().kind) {
            @case ('loading') {
              <p class="lic-state" role="status">{{ l().loading }}</p>
            }
            @case ('error') {
              <p class="lic-state" role="alert">{{ l().error }}</p>
            }
            @default {
              @if (primary(); as p) {
                <article class="lic-band" aria-labelledby="lic-band-t">
                  <div class="lic-band-main">
                    <p class="lic-eyebrow">{{ l().primaryEyebrow }}</p>
                    <h2 id="lic-band-t">{{ p.title }}</h2>
                    @if (status(p.expiresOn); as st) {
                      <!-- Doc 50 §4: the licence's status, from its expiry date. -->
                      <p class="lic-status" [class.expired]="st === 'expired'"><span class="sr">{{ l().statusSr }} </span>{{ l()[st] }}</p>
                    }
                    <p class="lic-number"><span class="sr">{{ l().numberSr }} </span><span dir="ltr">{{ p.number }}</span></p>
                    <dl class="lic-meta">
                      @if (p.issuer) {
                        <div><dt>{{ l().issuer }}</dt><dd>{{ p.issuer }}</dd></div>
                      }
                      @if (p.issuedOn) {
                        <div><dt>{{ l().issued }}</dt><dd>{{ date(p.issuedOn) }}</dd></div>
                      }
                      @if (p.expiresOn) {
                        <div><dt>{{ l().expires }}</dt><dd>{{ date(p.expiresOn) }}</dd></div>
                      }
                    </dl>
                  </div>
                  @if (p.asset; as asset) {
                    @if (asset.kind === 'image') {
                      <button type="button" class="btn btn-primary" (click)="lightbox.set(p)">{{ l().viewDoc }}</button>
                    } @else {
                      <a class="btn btn-primary" [href]="inlineUrl(asset.publicId)" target="_blank" rel="noopener">
                        {{ l().viewDoc }}<span class="sr"> {{ l().newWindow }}</span>
                      </a>
                    }
                  }
                </article>
              }

              <h2 class="h2 h2-compact lic-all-t">{{ l().all }}</h2>
              @if (!licences().length) {
                <p class="lic-state">{{ l().empty }}</p>
              } @else {
                <div class="lic-grid">
                  @for (lic of licences(); track lic.id) {
                    <article class="lic-card" [attr.aria-labelledby]="'lic-' + lic.id">
                      <div class="lic-thumb" [class.is-image]="lic.asset?.kind === 'image'">
                        @if (lic.asset; as asset) {
                          @if (asset.kind === 'image' || asset.previewReady) {
                            <app-img [publicId]="asset.publicId" [alt]="asset.kind === 'image' ? (asset.alt ?? lic.title) : ''" [kind]="asset.kind === 'pdf' ? 'pdf' : 'generic'" sizes="(min-width: 1000px) 300px, (min-width: 760px) 45vw, 90vw" />
                          } @else {
                            <span class="lic-pdf-ic"><app-icon name="doc" /></span>
                          }
                          @if (asset.kind === 'pdf') {
                            <span class="lic-tag" aria-hidden="true">PDF</span>
                          }
                        } @else {
                          <span class="lic-pdf-ic"><app-icon name="doc" /></span>
                        }
                      </div>
                      <div class="lic-bd">
                        <h3 [id]="'lic-' + lic.id">{{ lic.title }}</h3>
                        @if (lic.isPrimary) {
                          <span class="lic-chip">{{ l().primary }}</span>
                        }
                        <dl>
                          <div><dt>{{ l().number }}</dt><dd class="mono" dir="ltr">{{ lic.number }}</dd></div>
                          @if (lic.issuer) {
                            <div><dt>{{ l().issuer }}</dt><dd>{{ lic.issuer }}</dd></div>
                          }
                          @if (lic.issuedOn) {
                            <div><dt>{{ l().issued }}</dt><dd>{{ date(lic.issuedOn) }}</dd></div>
                          }
                        </dl>
                        @if (lic.asset; as asset) {
                          <div class="lic-acts">
                            @if (asset.kind === 'image') {
                              <button type="button" class="btn btn-ghost sm" (click)="lightbox.set(lic)">
                                {{ l().view }}<span class="sr"> — {{ lic.title }}</span>
                              </button>
                            } @else {
                              <a class="btn btn-ghost sm" [href]="inlineUrl(asset.publicId)" target="_blank" rel="noopener">
                                {{ l().view }}<span class="sr"> — {{ lic.title }} {{ l().newWindow }}</span>
                              </a>
                            }
                            <a class="btn btn-quiet sm" [href]="downloadUrl(lic)">
                              {{ l().download }} <span aria-hidden="true">↓</span><span class="sr"> — {{ lic.title }}</span>
                            </a>
                          </div>
                        } @else {
                          <p class="lic-nodoc">{{ l().noDoc }}</p>
                        }
                      </div>
                    </article>
                  }
                </div>
              }
            }
          }
        </div>
      </div>
    </div>

    <app-dialog [open]="lightbox() !== null" [wide]="true" [heading]="lightbox()?.title ?? ''" (close)="lightbox.set(null)">
      @if (lightbox(); as lic) {
        @if (lic.asset; as asset) {
          <div class="lic-lightbox">
            <app-img [publicId]="asset.publicId" [alt]="asset.alt ?? lic.title" [width]="asset.widthPx" [height]="asset.heightPx" sizes="90vw" />
          </div>
        }
      }
    </app-dialog>
  `,
})
export class LicensingComponent {
  readonly status = (expiresOn: string | null | undefined) => licenceStatus(expiresOn);
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly l = computed(() => this.dict().lic);

  private readonly home = toSignal(this.route.data.pipe(map((d) => d['home'] as HomePayload | null)));
  readonly sideNav = computed(() => governanceSideNav(this.dict(), this.locale(), this.home()?.governance));

  readonly state = signal<State>({ kind: 'loading' });
  readonly licences = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.licences : [];
  });
  /** The band shows only for a published primary licence. */
  readonly primary = computed(() => this.licences().find((l) => l.isPrimary) ?? null);
  readonly lightbox = signal<PublicLicence | null>(null);

  constructor() {
    // Re-fetch on a locale switch: titles and issuers are collapsed per locale.
    effect(() => {
      const locale = this.locale();
      untracked(() => {
        this.load();
        const l = this.dict().lic;
        this.seo.set({ title: `${l.title} — ${this.dict().short}`, description: l.lede, path: '/governance/licensing', locale });
      });
    });
  }

  private load(): void {
    this.state.set({ kind: 'loading' });
    this.api
      .get<{ data: PublicLicence[] }>('/licences')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.state.set({ kind: 'ready', licences: res.data ?? [] }),
        error: () => this.state.set({ kind: 'error' }),
      });
  }

  /** `YYYY-MM-DD` read at noon UTC, so no time zone moves it a day. */
  date(day: string): string {
    return formatDate(`${day}T12:00:00Z`, this.locale());
  }

  inlineUrl(publicId: string): string {
    return `/files/${publicId}?inline=1`;
  }

  downloadUrl(licence: PublicLicence): string | null {
    return licenceDownloadUrl(licence);
  }
}
