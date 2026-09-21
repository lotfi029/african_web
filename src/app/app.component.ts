import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LogoSpriteComponent } from './shared/ui/logo/logo-sprite.component';
import { ToastComponent } from './shared/ui/toast/toast.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LogoSpriteComponent, ToastComponent],
  template: `
    <app-logo-sprite />
    <router-outlet />
    <app-toast />
  `,
})
export class AppComponent {}
