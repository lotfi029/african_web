import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { ThemeService } from '../../../core/theme.service';
import { IconComponent } from '../icon/icon.component';

/**
 * docs/42 §4.4 — the theme toggle: header `.acts` (icon only), and the phone
 * menu and admin side-panel foot (`variant="row"`, icon + the current mode).
 * One button cycling light → dark → system. `aria-pressed` says whether
 * dark is what's showing; the visible label/title names the actual choice,
 * including "Automatic (device)", which a two-state pressed/not-pressed
 * can't. The icon follows what's showing, live, on `system` too.
 */
@Component({
  selector: 'app-theme-toggle',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './theme-toggle.component.css',
  host: { '[class.thm-host-row]': "variant() === 'row'" },
  template: `
    <button
      type="button"
      class="thm-btn"
      [class.thm-row]="variant() === 'row'"
      [attr.aria-pressed]="theme.effective() === 'dark'"
      [attr.aria-label]="variant() === 'icon' ? dict().theme.dark + ' — ' + current() : null"
      [title]="dict().theme.label + ': ' + current()"
      (click)="theme.cycle()"
    >
      <app-icon class="ico" [name]="theme.effective() === 'dark' ? 'moon' : 'sun'" />
      @if (variant() === 'row') {
        <span>{{ dict().theme.label }}: {{ current() }}</span>
      }
    </button>
  `,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
  private readonly localeSvc = inject(LocaleService);
  readonly dict = this.localeSvc.dict;

  readonly variant = input<'icon' | 'row'>('icon');

  readonly current = computed(() => {
    const t = this.dict().theme;
    const choice = this.theme.choice();
    return choice === 'system' ? t.system : choice === 'dark' ? t.darkMode : t.light;
  });
}
