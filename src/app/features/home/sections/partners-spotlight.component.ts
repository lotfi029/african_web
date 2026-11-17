import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { ImgComponent } from '../../../shared/ui/img/img.component';
import type { Partner } from '../../../core/api-types.public';

/** How long each partner stays featured. */
export const SPOTLIGHT_MS = 5_000;
/** The picker shows at most this many; "view all partners" covers the rest. */
export const SPOTLIGHT_PICKER_MAX = 9;

/**
 * W7 — the home partners section's third style, design C ("featured
 * partner"); restyled in the library & partners redesign (landing option C:
 * a light card, a larger logo plate and a website button) — see
 * docs/darafrica-design-implementation-plan.md §6 for the original. One large
 * card shows a partner — logo on a light plate, «شريك i من n», the name,
 * the brief and a link to the partner's page — and changes every 5 s, with
 * a progress bar and a grid of logos to pick from. Ported from the
 * prototype (designs/darafrica-variants.html, `.spot`/`.feat`/`.prog`/`.mini`).
 *
 * The server renders partner 1 and no timer. In the browser the rotation
 * starts after the first render, and only while it can be watched: never
 * under prefers-reduced-motion, and paused while the pointer is over the
 * section, while focus is inside it, while the tab is hidden and while the
 * section is off-screen. A visitor's own pick restarts the 5 s and makes
 * the card announce changes (aria-live polite); the automatic rotation
 * stays silent. With one partner there is no timer, bar or picker.
 */
@Component({
  selector: 'app-partners-spotlight',
  imports: [RouterLink, ImgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Unscoped, like the belt's: the rules reach the <img> inside app-img.
  encapsulation: ViewEncapsulation.None,
  styles: `
/* Library & partners redesign — landing option C: a light featured card
   (logo plate, «شريك i من n», name, brief, partner page + website), a
   progress bar, and one row of logo tiles to pick from. */
.pspot{display:flex;flex-direction:column;gap:16px}
.pspot-feat{position:relative;display:flex;gap:32px;align-items:center;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line);border-radius:24px;padding:28px 28px 36px;overflow:hidden;box-shadow:var(--sh-1)}
.pspot-plate{flex:0 0 260px;height:180px;border-radius:18px;background:var(--logo-plate);border:1px solid var(--line-2);display:grid;place-items:center;overflow:hidden;padding:22px 26px}
.pspot-plate app-img,.pspot-plate img{display:block;width:100%;height:100%;object-fit:contain}
.pspot-swap{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:8px;animation:pspot-in .5s var(--ease)}
.pspot-k{font-size:.8rem;font-weight:600;color:var(--sand-text)}
.pspot-feat h3{margin:0;font-size:1.5rem;color:var(--heading)}
.pspot-feat p{margin:0;color:var(--text-2);line-height:1.85;max-width:60ch;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.pspot-acts{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}
.pspot-prog{position:absolute;inset-inline:28px;bottom:14px;display:flex;gap:6px}
.pspot-prog button{flex:1;height:4px;border:0;border-radius:4px;background:var(--line);cursor:pointer;padding:0;position:relative;overflow:hidden}
/* A taller hit area than the 4px bar shows. */
.pspot-prog button::before{content:"";position:absolute;inset:-10px 0}
.pspot-prog button.cur::after{content:"";position:absolute;inset:0;background:var(--sand);transform-origin:var(--pspot-origin,right);animation:pspot-fill 5s linear forwards}
html[dir=ltr] .pspot-prog{--pspot-origin:left}
.pspot.is-paused .pspot-prog button.cur::after{animation-play-state:paused}
.pspot.is-still .pspot-prog button.cur::after{animation:none;transform:none}
.pspot-mini{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px;margin:0;padding:0;list-style:none}
.pspot-mini button{width:100%;min-height:84px;border:1px solid var(--line);background:var(--surface);border-radius:14px;padding:10px 8px 8px;cursor:pointer;display:flex;flex-direction:column;gap:6px;align-items:center;font:inherit;transition:border-color .25s,transform .25s var(--ease)}
.pspot-mini button:hover{transform:translateY(-2px);border-color:var(--accent-line)}
.pspot-mini button[aria-current="true"]{border:2px solid var(--accent);padding:9px 7px 7px}
.pspot-mini .pspot-plate{flex:none;width:100%;height:44px;border:0;border-radius:8px;padding:4px 8px}
.pspot-mini span.pspot-nm{font-size:.76rem;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
@media(max-width:599.98px){
  .pspot-feat{padding:20px 18px 32px;gap:18px}
  .pspot-feat > .pspot-plate{flex-basis:100%;height:150px}
  .pspot-mini{display:flex;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:4px}
  .pspot-mini li{flex:0 0 112px;scroll-snap-align:start}
}
@keyframes pspot-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes pspot-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.pspot-swap{animation:none}.pspot-mini button,.pspot-mini button:hover{transition:none;transform:none}}
  `,
  template: `
    @if (current(); as p) {
      <div
        class="pspot"
        [class.solo]="partners().length < 2"
        [class.is-paused]="paused()"
        [class.is-still]="!motionOk()"
        (mouseenter)="hovered.set(true)"
        (mouseleave)="hovered.set(false)"
        (focusin)="focused.set(true)"
        (focusout)="onFocusOut($event)"
      >
        <div class="pspot-feat" role="region" aria-roledescription="carousel" [attr.aria-label]="dict().home.partT" [attr.aria-live]="userPicked() ? 'polite' : 'off'">
          <span class="pspot-plate">
            <app-img [publicId]="p.logoAsset?.publicId" [alt]="p.name" [width]="p.logoAsset?.widthPx ?? null" [height]="p.logoAsset?.heightPx ?? null" sizes="260px" kind="logo" />
          </span>
          <!-- Keyed on the partner so the text fades in again on each change. -->
          @for (shown of [p]; track shown.id) {
            <div class="pspot-swap">
              @if (partners().length > 1) {
                <span class="pspot-k">{{ ofLabel(index() + 1) }}</span>
              }
              <h3>{{ shown.name }}</h3>
              @if (shown.brief) {
                <p>{{ shown.brief }}</p>
              }
              <div class="pspot-acts">
                <a class="btn btn-primary" [routerLink]="['/', locale(), 'partners', shown.slug]">{{ dict().partners.page }} <span aria-hidden="true">{{ locale() === 'ar' ? '←' : '→' }}</span></a>
                @if (shown.url) {
                  <a class="btn btn-ghost" [href]="shown.url" target="_blank" rel="noopener noreferrer">{{ dict().partners.visit }} <span aria-hidden="true">↗</span><span class="sr">{{ dict().partners.opensNew }}</span></a>
                }
              </div>
            </div>
          }
          @if (partners().length > 1) {
            <div class="pspot-prog">
              @for (q of partners(); track q.id; let i = $index) {
                <button type="button" [class.cur]="i === index()" [attr.aria-label]="ofLabel(i + 1)" [attr.aria-current]="i === index() ? 'true' : null" (click)="pick(i)"></button>
              }
            </div>
          }
        </div>
        @if (partners().length > 1) {
          <ul class="pspot-mini" [attr.aria-label]="dict().partners.pick">
            @for (q of picker(); track q.id; let i = $index) {
              <li>
                <button type="button" [attr.aria-label]="q.name" [attr.aria-current]="i === index() ? 'true' : 'false'" (click)="pick(i)">
                  <span class="pspot-plate"><app-img [publicId]="q.logoAsset?.publicId" alt="" [width]="q.logoAsset?.widthPx ?? null" [height]="q.logoAsset?.heightPx ?? null" sizes="120px" kind="logo" /></span>
                  <span class="pspot-nm" aria-hidden="true">{{ q.name }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
})
export class PartnersSpotlightComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);

  readonly partners = input.required<Partner[]>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;

  readonly index = signal(0);
  readonly current = computed(() => {
    const list = this.partners();
    return list.length ? list[Math.min(this.index(), list.length - 1)] : null;
  });
  readonly picker = computed(() => this.partners().slice(0, SPOTLIGHT_PICKER_MAX));
  /** True once the visitor picked a partner: changes are then announced. */
  readonly userPicked = signal(false);

  /** Browser only, and only when the visitor allows motion. */
  readonly motionOk = signal(false);
  readonly hovered = signal(false);
  readonly focused = signal(false);
  private readonly tabHidden = signal(false);
  private readonly offScreen = signal(false);
  readonly paused = computed(() => this.hovered() || this.focused() || this.tabHidden() || this.offScreen());
  /** Bumped by a pick, so the 5 s start again from that moment. */
  private readonly restart = signal(0);

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect((onCleanup) => {
      this.restart();
      if (!this.motionOk() || this.paused() || this.partners().length < 2) return;
      const id = setInterval(() => this.index.update((i) => (i + 1) % this.partners().length), SPOTLIGHT_MS);
      onCleanup(() => clearInterval(id));
    });

    afterNextRender(() => {
      const win = this.document.defaultView;
      const mq = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (!win || !mq) return;
      this.motionOk.set(!mq.matches);
      const onMotion = (e: MediaQueryListEvent) => this.motionOk.set(!e.matches);
      mq.addEventListener?.('change', onMotion);

      const onVisibility = () => this.tabHidden.set(this.document.hidden);
      this.document.addEventListener('visibilitychange', onVisibility);
      onVisibility();

      const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => this.offScreen.set(!(e?.isIntersecting ?? true))) : null;
      io?.observe(this.host.nativeElement);

      destroyRef.onDestroy(() => {
        mq.removeEventListener?.('change', onMotion);
        this.document.removeEventListener('visibilitychange', onVisibility);
        io?.disconnect();
      });
    });
  }

  pick(i: number): void {
    this.index.set(i);
    this.userPicked.set(true);
    this.restart.update((n) => n + 1);
  }

  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.host.nativeElement.contains(next)) this.focused.set(false);
  }

  ofLabel(i: number): string {
    return this.dict().partners.spotOf.replace('{i}', String(i)).replace('{n}', String(this.partners().length));
  }
}
