import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import type { Language } from '../../../core/api-types.public';

@Component({
  selector: 'app-home-language-strip',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="langbar">
      <div class="wrap">
        <span class="lbl">{{ dict().home.langsT }}</span>
        <div class="list">
          @for (lang of languages(); track lang.code) {
            <a [routerLink]="['/', locale(), 'gate']" [attr.dir]="lang.direction">{{ lang.nativeName }}</a>
          }
        </div>
        <a class="btn btn-dark sm" [routerLink]="['/', locale(), 'gate']">{{ dict().home.langsGo }} <span class="arr">→</span></a>
      </div>
    </div>
  `,
})
export class LanguageStripComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly languages = input.required<Language[]>();
  readonly locale = this.localeSvc.locale;
  readonly dict = this.localeSvc.dict;
}
