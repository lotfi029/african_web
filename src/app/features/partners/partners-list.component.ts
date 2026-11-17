import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { PartnerCardComponent } from './partner-card.component';
import { PARTNER_TYPES, type Partner, type PartnerType, type PartnersPage } from '../../core/api-types.public';

const LIMIT = 24;

/**
 * Library & partners redesign — `/:lang/partners`, as on ta3lom.sa/ar/partners:
 * the page heading and intro (site settings), then the partners in their
 * groups (implementation partners, supporters and endowments, awards — the
 * API sends them group by group, each in the editor's order), each partner a
 * centred card with its profile and website links, 24 at a time with "Load
 * more", and a closing "Become a partner" band that leads to the contact page.
 */
@Component({
  selector: 'app-partners-list',
  imports: [RouterLink, EmptyStateComponent, PartnerCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
.pp{padding-block:52px 72px}
.pp h1{margin:0;font-size:clamp(2rem,4.6vw,3rem)}
.pp-lede{margin:12px 0 0;color:var(--muted);font-size:1.08rem;max-width:60ch;line-height:1.85}
.pp-intro{margin-top:18px}
.pp-group{margin-top:48px;padding-block:0}
.pp-group h2{font-size:1.3rem;margin:0 0 20px}
.pp-grid{list-style:none;margin:0;padding:0;display:grid;gap:20px;grid-template-columns:minmax(0,1fr)}
@media(min-width:640px){.pp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:980px){.pp-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.pp-more{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:28px}
.pp-cta{margin-top:56px;background:var(--tint);border-radius:20px;padding:40px 24px;text-align:center}
/* Both are <section>s: the site's global section padding would double the spacing. */
.pp-cta h2{font-size:1.3rem;margin:0 0 10px}
.pp-cta p{margin:0 auto 22px;color:var(--text-2);max-width:56ch;line-height:1.85}
  `,
  template: `
    <div class="wrap pp">
      <nav class="crumbs" [attr.aria-label]="dict().partners.title"><a [routerLink]="['/', locale()]">{{ dict().nav.home }}</a><span aria-hidden="true">/</span><span>{{ dict().nav.partners }}</span></nav>
      <h1>{{ dict().nav.partners }}</h1>
      <p class="pp-lede">{{ dict().partners.lede }}</p>
      @if (intro(); as intro) {
        <div class="prose pp-intro" [innerHTML]="intro"></div>
      }

      @if (!items().length) {
        @if (loadError(); as message) {
          <app-empty-state [title]="message" />
        } @else if (loading()) {
          <p aria-busy="true">…</p>
        } @else {
          <app-empty-state [title]="dict().partners.empty" />
        }
      } @else {
        @for (group of groups(); track group.type) {
          <section class="pp-group" [attr.aria-labelledby]="'pg-' + group.type">
            <h2 [id]="'pg-' + group.type">{{ dict().partners.groups[group.type] }}</h2>
            <ul class="pp-grid" role="list">
              @for (p of group.items; track p.id) {
                <li><app-partner-card [partner]="p" /></li>
              }
            </ul>
          </section>
        }
        @if (total() > items().length || loadError()) {
          <div class="pp-more">
            @if (loadError(); as message) {
              <p role="alert">{{ message }}</p>
            }
            @if (total() > items().length) {
              <button class="btn btn-ghost" type="button" [disabled]="loading()" (click)="loadMore()">{{ dict().partners.loadMore }}</button>
            }
          </div>
        }
      }

      <section class="pp-cta" aria-labelledby="pp-cta-t">
        <h2 id="pp-cta-t">{{ dict().partners.ctaT }}</h2>
        <p>{{ dict().partners.ctaP }}</p>
        <a class="btn btn-primary" [routerLink]="['/', locale(), 'contact']">{{ dict().partners.ctaB }}</a>
      </section>
    </div>
  `,
})
export class PartnersListComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly items = signal<Partner[]>([]);
  readonly total = signal(0);
  readonly intro = signal<string | null>(null);

  /**
   * The loaded partners in their groups, in display order; a group with no
   * partner yet is left out. A partner from an API older than migration 024
   * has no type and is listed as a supporter.
   */
  readonly groups = computed(() => {
    const byType = new Map<PartnerType, Partner[]>();
    for (const p of this.items()) {
      const type = p.type ?? 'supporter';
      byType.set(type, [...(byType.get(type) ?? []), p]);
    }
    return PARTNER_TYPES.filter((t) => byType.has(t)).map((type) => ({ type, items: byType.get(type)! }));
  });
  private page = 1;
  // Bumped per request: a reply for a superseded one (an older locale, or a
  // page asked for before a locale switch) is dropped, never merged in.
  private requestSeq = 0;

  constructor() {
    // Re-fetched per locale: the intro and the names collapse by language.
    effect(() => {
      this.locale();
      untracked(() => this.fetchPage(1, false));
    });
    effect(() => {
      const locale = this.locale();
      const dict = this.dict();
      untracked(() => this.seo.set({ title: `${dict.partners.title} — ${dict.short}`, description: dict.partners.lede, path: '/partners', locale }));
    });
  }

  private fetchPage(page: number, append: boolean): void {
    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.loadError.set(null);
    this.api
      .get<PartnersPage>('/partners', { page, limit: LIMIT })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (seq !== this.requestSeq) return;
          this.items.update((current) => (append ? [...current, ...res.data] : res.data));
          this.total.set(res.total);
          this.intro.set(res.intro);
          this.page = page;
          this.loading.set(false);
        },
        error: () => {
          if (seq !== this.requestSeq) return;
          this.loading.set(false);
          // A failed "Load more" keeps the cards already shown; the message
          // sits above the button instead of replacing the grid.
          if (!append) {
            this.items.set([]);
            this.total.set(0);
          }
          this.loadError.set(this.dict().partners.error);
        },
      });
  }

  loadMore(): void {
    this.fetchPage(this.page + 1, true);
  }
}
