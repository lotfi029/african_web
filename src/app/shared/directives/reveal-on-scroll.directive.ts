import { AfterViewInit, Directive, ElementRef, OnDestroy, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Ports 05-core.js's reveal(): adds `.in` to `.rv`/`.stagger` elements once
 * they scroll into view. No-ops on the server and under
 * prefers-reduced-motion (FR-G-10, Trap 4) — the element is left visible
 * immediately in both cases via the CSS fallback, not by this directive.
 *
 * `.rv`/`.stagger` are visible by DEFAULT (base.css, plan H1 fix) — an
 * element only gets hidden here, via `.pre`, if it's off-screen at the
 * moment this directive runs. Anything already in the initial viewport is
 * never hidden at all, so there's no flash of hidden-then-shown content:
 * on a slow connection the whole page is readable immediately, and
 * animation is purely an enhancement for what scrolls in later.
 */
@Directive({ selector: '[appRevealOnScroll]' })
export class RevealOnScrollDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly platformId = inject(PLATFORM_ID);
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const target = this.el.nativeElement;
    const rect = target.getBoundingClientRect();
    const alreadyVisible = rect.top < window.innerHeight && rect.bottom > 0;
    if (alreadyVisible) return;

    target.classList.add('pre');
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('pre');
            entry.target.classList.add('in');
            this.observer?.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    this.observer.observe(target);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
