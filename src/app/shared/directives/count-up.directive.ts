import { Directive, ElementRef, PLATFORM_ID, effect, input, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

// Splits a stat's raw string into its leading numeric run (digits and
// thousand-separator commas) and whatever text follows it — "1,200" ->
// target 1200, suffix ""; "30+" -> target 30, suffix "+".
const NUMERIC_PREFIX = /^([\d,]+)(.*)$/;

/**
 * Ports 05-core.js's countUp(): animates a stat's numeric prefix from 0 to
 * its target value when scrolled into view (FR-H-04). Renders the final
 * value immediately on the server and under prefers-reduced-motion — no
 * animation ever depends on JS having run for the number to be correct.
 *
 * `Stat.value` is a free-text string, not a number, and the previous
 * implementation's `Number.parseInt(value, 10)` broke on exactly the
 * values this field is meant to hold: `parseInt("1,200")` stops at the
 * comma and returns `1` — undercounting by two orders of magnitude, not
 * just failing to animate — and even where parsing incidentally produced
 * the right number (`parseInt("30+")` -> `30`), the animation's own final
 * frame overwrote the whole string with the bare digits, silently
 * dropping the "+". Both are fixed the same way: parse the leading
 * numeric run (comma-aware) once, animate that number, and re-append
 * whatever text followed it at every frame — never replace the full
 * string with a number alone.
 *
 * Plan L9: reads `appCountUp` inside an `effect()`, not once in
 * `ngAfterViewInit`, so a later change to the bound value (a stats
 * refetch, any case where the same tracked element is reused with a new
 * value) re-renders instead of leaving the element showing whatever
 * animated in on the very first assignment. Each run tears down its own
 * `IntersectionObserver` via the effect's cleanup callback before the
 * next run (or on directive destroy), so a mid-animation value change
 * can't leave two observers watching the same element.
 */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective {
  readonly appCountUp = input.required<string>();

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    effect((onCleanup) => {
      const raw = this.appCountUp();
      const el = this.el.nativeElement;
      const match = NUMERIC_PREFIX.exec(raw.trim());

      if (!match) {
        // No leading number at all — nothing to animate; render verbatim
        // rather than let a bad parseInt() silently zero it out.
        el.textContent = raw;
        return;
      }

      const target = Number.parseInt(match[1].replace(/,/g, ''), 10);
      const suffix = match[2];
      el.textContent = this.render(target, suffix);

      if (!isPlatformBrowser(this.platformId)) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              this.animate(target, suffix);
              observer.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.4 },
      );
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }

  private animate(target: number, suffix: string): void {
    const el = this.el.nativeElement;
    const duration = 1100;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      el.textContent = this.render(Math.round(target * eased), suffix);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // NFR-10: Latin digits and thousand-grouping unconditionally, regardless
  // of UI locale — the same convention core/format.ts's formatDate/
  // formatBytes already follow, for the same reason (this is a
  // data-formatting choice, not a translation).
  private render(value: number, suffix: string): string {
    return `${value.toLocaleString('en-US')}${suffix}`;
  }
}
