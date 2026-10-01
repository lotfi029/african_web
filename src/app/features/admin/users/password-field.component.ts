import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import { LocaleService } from '../../../core/locale.service';
import { generatePassword, passwordChecks, type PasswordIdentity } from '../../../core/password-policy';

/**
 * Doc 50 §6.1: a password an admin sets for someone else — show/hide, a
 * generator (16 random characters, shown once with a copy button so it
 * can be handed over) and a checklist mirroring the API's policy.
 */
@Component({
  selector: 'app-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pwf">
      <label [for]="fieldId()">{{ label() }}</label>
      <div class="pwf-row">
        <input
          [id]="fieldId()"
          [type]="visible() ? 'text' : 'password'"
          dir="ltr"
          autocomplete="new-password"
          spellcheck="false"
          [value]="value()"
          [attr.aria-describedby]="fieldId() + '-rules'"
          [attr.aria-invalid]="!!error() || null"
          (input)="onInput($any($event.target).value)"
        />
        <button type="button" class="btn btn-quiet xs" [attr.aria-pressed]="visible()" (click)="visible.set(!visible())">{{ visible() ? u().hide : u().show }}</button>
        <button type="button" class="btn btn-ghost xs" (click)="generate()">{{ u().generate }}</button>
      </div>
      @if (generated()) {
        <p class="pwf-gen" role="status">
          {{ u().generatedNote }}
          <button type="button" class="btn btn-quiet xs" (click)="copy()">{{ copied() ? u().copied : u().copy }}</button>
        </p>
      }
      <ul class="pwf-rules" [id]="fieldId() + '-rules'">
        @for (c of checks(); track c.rule) {
          <li [class.ok]="c.ok"><span aria-hidden="true">{{ c.ok ? '✓' : '•' }}</span> {{ u().rules[c.rule] }}</li>
        }
      </ul>
      @if (error(); as e) {
        <span class="field-error" role="alert">{{ e }}</span>
      }
    </div>
  `,
  styles: `
    .pwf {
      display: grid;
      gap: 6px;
    }
    .pwf-row {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    .pwf-row input {
      flex: 1;
      min-width: 0;
      font-family: var(--fm);
    }
    .pwf-gen {
      margin: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 0.86rem;
      color: var(--warn-fg, var(--text-2));
    }
    .pwf-rules {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 2px;
      font-size: 0.84rem;
      color: var(--muted);
    }
    .pwf-rules li.ok {
      color: var(--ok-fg, var(--accent));
    }
  `,
})
export class PasswordFieldComponent {
  private readonly localeSvc = inject(LocaleService);
  readonly u = computed(() => this.localeSvc.dict().admin.u);

  readonly value = model('');
  readonly identity = input<PasswordIdentity>({});
  readonly label = input('');
  readonly fieldId = input('pw');
  /** An error the API returned for this field (already localized). */
  readonly error = input<string | null>(null);

  readonly visible = signal(false);
  readonly generated = signal(false);
  readonly copied = signal(false);
  readonly checks = computed(() => passwordChecks(this.value(), this.identity()));

  onInput(v: string): void {
    this.generated.set(false);
    this.value.set(v);
  }

  generate(): void {
    this.value.set(generatePassword(this.identity()));
    this.visible.set(true);
    this.generated.set(true);
    this.copied.set(false);
  }

  copy(): void {
    void navigator.clipboard?.writeText(this.value()).then(
      () => this.copied.set(true),
      () => {},
    );
  }
}
