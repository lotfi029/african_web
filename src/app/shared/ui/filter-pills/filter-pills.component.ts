import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface FilterPill {
  code: string;
  label: string;
}

/** Ports 05-core.js's langFilter() — a row of toggle pills, one active at a time. */
@Component({
  selector: 'app-filter-pills',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="filters">
      <button type="button" [class.on]="active() === 'all'" (click)="select.emit('all')">{{ allLabel() }}</button>
      @for (pill of pills(); track pill.code) {
        <button type="button" [class.on]="active() === pill.code" (click)="select.emit(pill.code)">{{ pill.label }}</button>
      }
    </div>
  `,
})
export class FilterPillsComponent {
  readonly pills = input.required<FilterPill[]>();
  readonly active = input<string>('all');
  readonly allLabel = input<string>('All');
  readonly select = output<string>();
}
