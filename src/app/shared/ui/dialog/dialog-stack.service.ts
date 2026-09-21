import { Injectable } from '@angular/core';

/**
 * Tracks how many `<app-dialog>` instances are open at once, so the
 * body-scroll lock (plan D5) only locks on the first one to open and only
 * unlocks once the last one closes — a plain per-dialog "lock on open,
 * unlock on close" would have the *second* dialog's close unlock
 * scrolling while the first is still open, if two ever stack.
 */
@Injectable({ providedIn: 'root' })
export class DialogStackService {
  private openCount = 0;
  private previousOverflow: string | null = null;
  private previousPaddingEnd: string | null = null;

  open(): void {
    if (this.openCount === 0 && typeof document !== 'undefined') {
      const body = document.body;
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      this.previousOverflow = body.style.overflow;
      this.previousPaddingEnd = body.style.paddingInlineEnd;
      body.style.overflow = 'hidden';
      // Compensates for the scrollbar disappearing so the page doesn't
      // shift sideways by its width while a dialog is open.
      if (scrollbarWidth > 0) body.style.paddingInlineEnd = `${scrollbarWidth}px`;
    }
    this.openCount++;
  }

  close(): void {
    this.openCount = Math.max(0, this.openCount - 1);
    if (this.openCount === 0 && typeof document !== 'undefined') {
      document.body.style.overflow = this.previousOverflow ?? '';
      document.body.style.paddingInlineEnd = this.previousPaddingEnd ?? '';
      this.previousOverflow = null;
      this.previousPaddingEnd = null;
    }
  }
}
