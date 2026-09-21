import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Renders the hidden `<svg><g id="lg-*">` sprite once at the app root so
 * every `<app-logo>` instance can reference it via `<use href="#lg-mark">`
 * etc. Ported from homeafrican-site/src/02-logo.html with the embedded C2PA
 * provenance manifest stripped (plan correction 10).
 */
@Component({
  selector: 'app-logo-sprite',
  templateUrl: './logo-sprite.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogoSpriteComponent {}
