import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import type { Language } from '../../../core/api-types.public';
import { targetFor } from '../../../core/nav-data';

@Component({
  selector: 'app-home-language-strip',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="langbar">
      <div class="wrap">
        <span class="lbl">{{ dict().home.langsT }}</span>
        <!-- .langs, not .list: the global .list rule (news/library rows in
             components.css) was matching these links too and turning each
             one into a padded, underlined grid row — the stacked, clipped
             strip visitors saw on phones. -->
        <div class="langs">
          <!-- docs/42 §5: a chip opens that language's library, filtered, on
               the first type that has items (targetFor, core/nav-data.ts).
               A language with nothing published yet isn't a dead link to
               the gate any more: it reads "soon". -->
          @for (lang of languages(); track lang.code) {
            @if (target(lang); as t) {
              <a [routerLink]="['/', locale(), 'library', t]" [queryParams]="{ itemLang: lang.code }" [attr.dir]="lang.direction">{{ lang.nativeName }}</a>
            } @else {
              <span class="langs-soon">
                <span [attr.dir]="lang.direction">{{ lang.nativeName }}</span>
                <small>{{ dict().home.langSoon }}</small>
              </span>
            }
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
  readonly target = targetFor;
}
