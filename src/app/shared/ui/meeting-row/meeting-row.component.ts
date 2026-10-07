import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../core/locale.service';
import { formatDate } from '../../../core/format';
import type { MeetingListItem } from '../../../core/api-types.public';
import { IconComponent } from '../icon/icon.component';

/**
 * Doc 52 §1.4: one meeting in a list — extracted from governance.component.ts
 * so the meetings page and the assembly hub's "latest meetings" share it.
 * `sub` is the meetings page's route segment (`assembly-meetings` /
 * `board-meetings`); the row links to `/:lang/governance/:sub/:id`.
 */
@Component({
  selector: 'app-meeting-row',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:block' },
  template: `
    @let mt = meeting();
    <a class="meet" [routerLink]="['/', locale(), 'governance', sub(), mt.id]">
      <div class="meta">
        <span>{{ dict().govPage.meetingNo }} {{ mt.meetingNo }}</span>
        <span class="date">{{ date(mt.heldOn) }}</span>
        @if (mt.venue) {
          <span>{{ mt.venue }}</span>
        }
        @if (mt.hasMinutes) {
          <!-- hasMinutes, not minutesAsset (plan C4): list routes never join
               the asset, so minutesAsset is always null here. -->
          <span class="mins"><app-icon name="doc" />{{ dict().govPage.minutes }}</span>
        }
      </div>
      <h3>{{ mt.title }}</h3>
      @if (mt.summary) {
        <p>{{ mt.summary }}</p>
      }
    </a>
  `,
})
export class MeetingRowComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly meeting = input.required<MeetingListItem>();
  readonly sub = input.required<string>();
  readonly dict = this.localeSvc.dict;
  readonly locale = this.localeSvc.locale;
  readonly date = (iso: string | null | undefined) => formatDate(iso, this.localeSvc.locale());
}
