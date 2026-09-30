import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mdPreview } from './markdown-preview';

/**
 * A Markdown textarea with its live preview and character count — the
 * inline editor's `markdown` field, extracted so site settings can use it
 * too (doc 46 F4, the «طريقة التبرع» pair). `display: contents`, so the
 * label and the editor sit in the parent `.field` exactly as before.
 */
@Component({
  selector: 'app-md-field',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // In the stylesheet, not a host `style` attribute: the CSP blocks inline styles.
  styles: `
    :host {
      display: contents;
    }
  `,
  template: `
    <label [for]="fieldId()">{{ label() }}</label>
    <div class="md-wrap">
      <div class="md-split">
        <textarea [id]="fieldId()" dir="auto" [name]="name()" [ngModel]="value()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="valueChange.emit($event)"></textarea>
        <!-- Plain string: [innerHTML] runs Angular's sanitizer on it. -->
        <div class="md-prev prose" [innerHTML]="preview()"></div>
      </div>
      <div class="md-foot">{{ length() }} {{ countLabel() }}</div>
    </div>
  `,
})
export class MdFieldComponent {
  readonly fieldId = input.required<string>();
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input<string | null | undefined>('');
  readonly countLabel = input('');
  readonly valueChange = output<string>();

  readonly preview = computed(() => mdPreview(this.value()));
  readonly length = computed(() => String(this.value() ?? '').length);
}
