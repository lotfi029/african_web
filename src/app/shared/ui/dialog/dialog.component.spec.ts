import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DialogComponent } from './dialog.component';

/** The asset picker's shape: its own dialog and its alt-text dialog are siblings. */
@Component({
  imports: [DialogComponent],
  template: `
    <div class="page">page</div>
    <div class="host">
      <app-dialog id="outer" [open]="outer()" heading="outer"><button id="ob">ok</button></app-dialog>
      <app-dialog id="inner" [open]="inner()" heading="inner"><input id="ii" /></app-dialog>
    </div>
  `,
})
class TwoDialogsComponent {
  readonly outer = signal(false);
  readonly inner = signal(false);
}

const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

describe('DialogComponent nested in a sibling dialog (AFRICA-FIX-8)', () => {
  it('a second dialog opened over its sibling is not left inert', async () => {
    const fixture = TestBed.createComponent(TwoDialogsComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    fixture.componentInstance.outer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await frames();
    // The outer dialog isolates itself: the page and its sibling dialog's host become inert.
    expect(el.querySelector('.page')!.hasAttribute('inert')).toBe(true);
    expect(el.querySelector('#inner')!.hasAttribute('inert')).toBe(true);

    fixture.componentInstance.inner.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    // Nothing on the inner dialog's own path to <body> may stay inert.
    for (let n: HTMLElement | null = el.querySelector<HTMLElement>('#ii'); n && n !== document.body; n = n.parentElement) {
      expect(n.hasAttribute('inert'), n.tagName + '#' + n.id).toBe(false);
    }
    fixture.destroy();
  });
});
