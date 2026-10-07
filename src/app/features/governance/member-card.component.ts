import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../core/locale.service';
import { memberInitial, telHref } from '../../core/member';
import { ImgComponent } from '../../shared/ui/img/img.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import type { BodyMember } from '../../core/api-types.public';

/**
 * Doc 50 §3.2: one member, after ta3lom's leadership cards (structure
 * only) — photo or initial, name, job title, a three-line brief, phone and
 * email when set, and "Profile" (doc 52 §2: every member has one). The profile link
 * sits at the card's foot so cards in a row line up.
 */
@Component({
  selector: 'app-member-card',
  imports: [RouterLink, ImgComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mem' },
  template: `
    <!-- Doc 52 §2: every member has a profile. The photo and the name link
         to it too (a bigger tap target on phones), but out of the tab order —
         "Profile" at the foot is the one link keyboard users meet. The name
         stays readable in its heading; only the duplicate photo link is
         hidden from screen readers. -->
    <a class="mem-av-link" [routerLink]="profileLink()" tabindex="-1" aria-hidden="true">
      <span class="mem-av" [class.ini]="!member().photoAsset">
        @if (member().photoAsset; as photo) {
          <app-img [publicId]="photo.publicId" [alt]="photo.alt ?? member().name" [width]="photo.widthPx" [height]="photo.heightPx" sizes="96px" kind="person" />
        } @else {
          <span aria-hidden="true">{{ initial() }}</span>
        }
      </span>
    </a>
    <h3><a class="mem-name-link" [routerLink]="profileLink()" tabindex="-1">{{ member().name }}</a></h3>
    <p class="mem-role">{{ member().role }}</p>
    @if (member().termFromYear; as year) {
      <p class="mem-term">{{ dict().member.since.replace('{year}', year) }}</p>
    }
    @if (member().brief) {
      <p class="mem-brief">{{ member().brief }}</p>
    }
    @if (member().phone || member().email) {
      <ul class="mem-contact">
        @if (member().phone; as phone) {
          <li>
            <a [href]="tel()" dir="ltr"><app-icon name="phone" aria-hidden="true" /><span class="sr">{{ dict().member.phone }}: </span>{{ phone }}</a>
          </li>
        }
        @if (member().email; as email) {
          <li>
            <a [href]="'mailto:' + email" dir="ltr"><app-icon name="mail" aria-hidden="true" /><span class="sr">{{ dict().member.email }}: </span>{{ email }}</a>
          </li>
        }
      </ul>
    }
    <a class="mem-more" [routerLink]="profileLink()" [attr.aria-label]="profileLabel()">
      {{ dict().member.profile }} <span class="arr" aria-hidden="true">→</span>
    </a>
  `,
})
export class MemberCardComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly member = input.required<BodyMember>();
  /** `assembly-members` or `board-members` — the profile link's section. */
  readonly sub = input.required<string>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly initial = computed(() => memberInitial(this.member().name));
  readonly tel = computed(() => telHref(this.member().phone ?? ''));
  readonly profileLink = computed(() => ['/', this.locale(), 'governance', this.sub(), this.member().id]);
  readonly profileLabel = computed(() => this.dict().member.profileOf.replace('{name}', this.member().name));
}
