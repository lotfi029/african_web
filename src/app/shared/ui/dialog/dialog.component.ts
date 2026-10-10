import { ChangeDetectionStrategy, Component, ElementRef, Injector, PLATFORM_ID, afterNextRender, effect, inject, input, output, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LocaleService } from '../../../core/locale.service';
import { DialogIdService } from './dialog-id.service';
import { DialogStackService } from './dialog-stack.service';

/**
 * Ports the prototype's `.modal`/`.box` — a simple open/close dialog with no
 * overlay-stack dependency. Each feature owns its own open-state signal and
 * projects its content; the iframe/video inside is only ever created while
 * `open` is true (FR-L-15 — never pre-render provider embeds).
 *
 * Plan W4-1: this had none of the WCAG 2.1 AA basics for a modal — no
 * `role`/`aria-modal`/`aria-labelledby`, no focus trap, no focus
 * restoration, no Escape handler, and a hardcoded English close label.
 * Every video, news item, photo and audio player goes through this
 * component, so it was most of the site's interactive surface failing on
 * this one gap. The closed state was already correct
 * (`visibility:hidden` keeps it out of the tab order and the
 * accessibility tree without any of this), so all of the work below is
 * scoped to the open state.
 */
@Component({
  selector: 'app-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal" [class.open]="open()" (click)="onBackdrop($event)" (keydown)="onKeydown($event)">
      <div class="box" [class.wide]="wide()" role="dialog" aria-modal="true" [attr.aria-labelledby]="headingId" tabindex="-1" #box>
        <div class="hd">
          <h3 [id]="headingId">{{ heading() }}</h3>
          <button class="x" type="button" (click)="close.emit()" [attr.aria-label]="dict().close">&times;</button>
        </div>
        <div class="body">
          <ng-content />
        </div>
      </div>
    </div>
  `,
})
export class DialogComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly dialogIds = inject(DialogIdService);
  private readonly dialogStack = inject(DialogStackService);
  private readonly injector = inject(Injector);
  readonly dict = this.localeSvc.dict;

  readonly open = input(false);
  readonly heading = input('');
  readonly wide = input(false);
  readonly close = output<void>();

  // A per-request-scoped service, not a module-level counter (plan D5):
  // Angular's SSR builds a fresh root injector per request, the same
  // property that already makes LocaleService safe — a plain `let` here
  // is per-*process*, so the server kept counting across every request it
  // ever handled while the client always started at 0, guaranteeing an
  // id/aria-labelledby mismatch between SSR HTML and hydration.
  readonly headingId = this.dialogIds.nextId();
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  private restoreFocusTo: HTMLElement | null = null;
  // Populated while open with every element `inert`-ed to isolate the
  // dialog (see makeSiblingsInert below), so close() can precisely undo
  // only what open() did.
  private inertedSiblings: HTMLElement[] = [];
  // Distinguishes a real open→close transition from this effect's first
  // run at `open() === false` (every dialog starts closed) — without it,
  // dialogStack.close() would fire once per dialog instance on mount,
  // before dialogStack.open() ever ran for it.
  private wasOpen = false;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (!isPlatformBrowser(this.platformId)) return;

      if (isOpen) {
        this.wasOpen = true;
        // A dialog nested inside another already-open one (the asset
        // picker's own alt-edit dialog, opened while its picker dialog is
        // still open, is exactly this case) can reach this point already
        // carrying `inert`: while it was still closed, the OUTER dialog's
        // own makeSiblingsInert() walk (below) saw it as just another
        // sibling to isolate, with no way to know it was itself a dialog
        // that would open later. That `inert` is only ever cleared by the
        // dialog that SET it, on ITS OWN close — which for a still-open
        // outer dialog never happens while this one is opening. Left
        // alone, this dialog renders fully visible (the CSS transition
        // has no idea `inert` exists) but is completely inert at the
        // browser level: unclickable, untypeable, unfocusable, despite
        // looking correct on screen. Clearing it off this dialog's own
        // root, every time it opens, is a no-op when nothing set it and
        // the fix when something did — cheaper and more robust than
        // trying to have every ancestor dialog predict which siblings
        // might open later and skip them.
        //
        // AFRICA-FIX-8: the WHOLE path up to <body>, not only `.modal`. The
        // outer walk marks siblings of every ancestor, so what it inerted
        // here is usually this dialog's host (`<app-dialog>`, the sibling of
        // the picker's own), one level above `.modal` — clearing `.modal`
        // alone left the picker's alt-text dialog dead to every click.
        for (let el = this.box()?.nativeElement ?? null; el && el !== document.body; el = el.parentElement) {
          el.removeAttribute('inert');
        }
        // Captured before moving focus into the dialog, so closing it can
        // put focus back exactly where the visitor triggered it from.
        this.restoreFocusTo = document.activeElement as HTMLElement | null;
        this.dialogStack.open();
        // afterNextRender alone isn't enough here — verified with a debug
        // trace: at that point `.modal` already carries the `open` class
        // (Angular's own DOM update has landed), but
        // getComputedStyle(.modal).visibility still reads "hidden" and
        // opacity still reads "0". components.css animates both via
        // `transition:opacity .28s …,visibility .28s` — and a browser
        // only starts a CSS transition on the *next* style/paint pass
        // after the class change is first recognised; querying computed
        // style synchronously (or on the same microtask/render callback)
        // that made the change still sees the pre-transition values. The
        // standard fix for "wait until a just-triggered CSS transition
        // has actually started" is a *second* animation frame, not one —
        // the first rAF is when the browser notices the class changed and
        // begins the transition, the second is once that's reflected.
        // `afterNextRender` gets `box()` safely attached and the class
        // applied; the double rAF nested inside it is what makes
        // `.focus()` land on an element the browser now agrees is
        // visible.
        afterNextRender(
          () => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                const boxEl = this.box()?.nativeElement;
                if (boxEl) this.inertedSiblings = makeSiblingsInert(boxEl);
                boxEl?.focus();
              });
            });
          },
          { injector: this.injector },
        );
      } else if (this.wasOpen) {
        this.wasOpen = false;
        // Un-inert the page *before* handing focus back (docs/42 §5.3, found
        // by scripts/e2e-beneficiaries.mjs): `focus()` on an element inside
        // an inert subtree is silently ignored, so restoring first left focus
        // on <body> after every dialog closed, never on the control that
        // opened it.
        for (const el of this.inertedSiblings) el.removeAttribute('inert');
        this.inertedSiblings = [];
        this.dialogStack.close();
        if (this.restoreFocusTo) {
          this.restoreFocusTo.focus();
          this.restoreFocusTo = null;
        }
      }
    });
  }

  onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close.emit();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // B3 (inline-editor's confirm-discard dialog is the first caller to
      // actually nest one open `<app-dialog>` inside another — the asset
      // picker's own nested alt-edit dialog exists but isn't reachable
      // while a *different* dialog sits on top of it): without this, the
      // keydown bubbles from the inner `.modal` up through the DOM to the
      // outer one, and outer's own `onKeydown` also sees the same
      // Escape and closes too — one keypress closing both, discarding the
      // confirm along with whatever it was meant to confirm.
      event.stopPropagation();
      this.close.emit();
      return;
    }
    if (event.key !== 'Tab') return;

    // A focus trap: Tab/Shift+Tab cycle through the dialog's own focusable
    // elements only, wrapping at each end, so focus can never silently
    // escape to the page behind it while open.
    const focusable = this.focusableElements();
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusableElements(): HTMLElement[] {
    const root = this.box()?.nativeElement;
    if (!root) return [];
    return Array.from(
      root.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])',
      ),
    );
  }
}

/**
 * Marks `inert` on every element that is a sibling of some ancestor of
 * `dialogEl`, up to (not including) `document.body` — i.e. everything on
 * the page that is *not* on the direct path from the dialog to the root.
 * The Tab-key focus trap (onKeydown above) already stops keyboard focus
 * from leaving the dialog, but it does nothing for a screen reader's
 * virtual cursor, the browser's own find-in-page, or a mobile screen
 * reader's swipe navigation — all of which can still land on "the page
 * behind" without ever pressing Tab. `inert` closes that gap completely,
 * for free, in every one of those interaction modes at once (plan D5).
 *
 * This walks the DOM at runtime rather than requiring every dialog-hosting
 * component (library-list, hero, governance, products, contact, ...) to
 * mark its own non-dialog content `inert` by hand — dialogs here are
 * rendered inline wherever each feature's own template puts them, not
 * through a single shared overlay portal, so a purely template-driven
 * `inert` binding would have to be added in every one of those templates
 * individually and kept in sync forever. Returns the list of elements it
 * touched, so the caller can remove `inert` from exactly those and only
 * those on close.
 */
function makeSiblingsInert(dialogEl: HTMLElement): HTMLElement[] {
  const inerted: HTMLElement[] = [];
  let node: HTMLElement | null = dialogEl;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (parent) {
      for (const sibling of Array.from(parent.children)) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.hasAttribute('inert')) {
          sibling.setAttribute('inert', '');
          inerted.push(sibling);
        }
      }
    }
    node = parent;
  }
  return inerted;
}
