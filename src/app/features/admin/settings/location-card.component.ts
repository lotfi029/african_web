import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { LocaleService } from '../../../core/locale.service';
import { buildMapEmbed } from '../../../core/map-embed';
import type { AdminSiteLocation } from '../../../core/api-types.admin';

export interface LocationChange {
  value: AdminSiteLocation | null;
  valid: boolean;
}

/** Parses the card's text inputs into the API's `location` object, or null when it doesn't meet the API's bounds. */
export function parseLocation(f: { lat: string; lng: string; zoom: string; labelAr: string; labelEn: string; provider: 'osm' | 'google' }): AdminSiteLocation | null {
  const lat = Number(f.lat);
  const lng = Number(f.lng);
  const zoom = Number(f.zoom);
  if (f.lat.trim() === '' || f.lng.trim() === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (!Number.isInteger(zoom) || zoom < 3 || zoom > 19) return null;
  const labelAr = f.labelAr.trim();
  if (!labelAr || labelAr.length > 120 || f.labelEn.trim().length > 120) return null;
  return { lat, lng, zoom, labelAr, labelEn: f.labelEn.trim() || null, provider: f.provider };
}

/**
 * Doc 46 F4: the «الموقع على الخريطة» card — ta3lom's `location-card`
 * without geocoding (that needs an external key). The `location` object is
 * one field: this card emits it whole, or null for «إزالة الموقع». The
 * preview is the same numbers-only embed the contact page renders.
 */
@Component({
  selector: 'app-location-card',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="loc-card">
      <legend>{{ f().mapT }}</legend>
      <p class="hint">{{ f().mapP }}</p>
      @if (enabled()) {
        <div class="edgrid">
          <div class="field">
            <label for="loc-lat">{{ f().lat }}</label>
            <input id="loc-lat" name="loc-lat" inputmode="decimal" dir="ltr" [ngModel]="lat()" (ngModelChange)="lat.set($event); emit()" [ngModelOptions]="{ standalone: true }" />
          </div>
          <div class="field">
            <label for="loc-lng">{{ f().lng }}</label>
            <input id="loc-lng" name="loc-lng" inputmode="decimal" dir="ltr" [ngModel]="lng()" (ngModelChange)="lng.set($event); emit()" [ngModelOptions]="{ standalone: true }" />
          </div>
          <div class="field">
            <label for="loc-zoom">{{ f().zoom }}</label>
            <input id="loc-zoom" name="loc-zoom" type="number" min="3" max="19" step="1" dir="ltr" [ngModel]="zoom()" (ngModelChange)="zoom.set(String($event ?? '')); emit()" [ngModelOptions]="{ standalone: true }" />
          </div>
          <div class="field">
            <span class="loc-lbl" id="loc-prov">{{ f().provider }}</span>
            <!-- A segmented control: 44px targets, one tab stop, arrow keys move. -->
            <div class="loc-seg" role="radiogroup" aria-labelledby="loc-prov" (keydown)="onProviderKey($event)">
              @for (p of providers; track p) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="provider() === p"
                  [attr.tabindex]="provider() === p ? 0 : -1"
                  (click)="provider.set(p); emit()"
                >
                  {{ p === 'osm' ? f().osm : f().google }}
                </button>
              }
            </div>
          </div>
          <div class="field">
            <label for="loc-lar">{{ f().labelAr }}</label>
            <input id="loc-lar" name="loc-lar" maxlength="120" [ngModel]="labelAr()" (ngModelChange)="labelAr.set($event); emit()" [ngModelOptions]="{ standalone: true }" />
          </div>
          <div class="field">
            <label for="loc-len">{{ f().labelEn }}</label>
            <input id="loc-len" name="loc-len" maxlength="120" dir="ltr" [ngModel]="labelEn()" (ngModelChange)="labelEn.set($event); emit()" [ngModelOptions]="{ standalone: true }" />
          </div>
          @if (!parsed()) {
            <p class="field-error full" role="alert">{{ f().mapInvalid }}</p>
          }
          <div class="full loc-prev">
            @if (previewUrl(); as url) {
              <iframe [src]="url" [title]="f().mapPreview" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
            }
          </div>
          <div class="full">
            <button type="button" class="btn btn-danger sm" (click)="remove()">{{ f().removeMap }}</button>
          </div>
        </div>
      } @else {
        <button type="button" class="btn btn-ghost sm" (click)="enable()">{{ f().addMap }}</button>
      }
    </fieldset>
  `,
  styles: `
    .loc-card {
      margin: 0;
      padding: 18px 20px;
      border: 1px solid var(--line);
      border-radius: var(--r2);
      min-width: 0;
    }
    .loc-card legend {
      padding: 0 6px;
      font-weight: 700;
    }
    .loc-lbl {
      font-weight: 600;
      font-size: 0.92rem;
    }
    .loc-seg {
      display: inline-flex;
      flex-wrap: wrap;
      border: 1px solid var(--line);
      border-radius: var(--r);
      overflow: hidden;
      align-self: start;
    }
    .loc-seg button {
      min-height: 44px;
      padding: 0 16px;
      border: 0;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      cursor: pointer;
    }
    .loc-seg button[aria-checked='true'] {
      background: var(--teal);
      color: #fff;
      font-weight: 600;
    }
    .loc-seg button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -3px;
    }
    .loc-prev iframe {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      max-height: 360px;
      border: 1px solid var(--line);
      border-radius: var(--r);
    }
  `,
})
export class LocationCardComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly value = input<AdminSiteLocation | null>(null);
  readonly changed = output<LocationChange>();

  readonly f = computed(() => this.localeSvc.dict().admin.f46);
  readonly providers = ['osm', 'google'] as const;
  readonly String = String;

  readonly enabled = signal(false);
  readonly lat = signal('');
  readonly lng = signal('');
  readonly zoom = signal('15');
  readonly labelAr = signal('');
  readonly labelEn = signal('');
  readonly provider = signal<'osm' | 'google'>('osm');

  readonly parsed = computed(() =>
    parseLocation({ lat: this.lat(), lng: this.lng(), zoom: this.zoom(), labelAr: this.labelAr(), labelEn: this.labelEn(), provider: this.provider() }),
  );
  // Safe: built from parsed numbers only, on the two allowed map origins.
  readonly previewUrl = computed<SafeResourceUrl | null>(() => {
    const links = buildMapEmbed(this.parsed());
    return links ? this.sanitizer.bypassSecurityTrustResourceUrl(links.embedUrl) : null;
  });

  constructor() {
    // Mirrors the loaded (or reverted) value into the inputs.
    effect(() => {
      const v = this.value();
      untracked(() => {
        this.enabled.set(!!v);
        this.lat.set(v ? String(v.lat) : '');
        this.lng.set(v ? String(v.lng) : '');
        this.zoom.set(v ? String(v.zoom) : '15');
        this.labelAr.set(v?.labelAr ?? '');
        this.labelEn.set(v?.labelEn ?? '');
        this.provider.set(v?.provider ?? 'osm');
      });
    });
  }

  enable(): void {
    this.enabled.set(true);
    this.emit();
  }

  remove(): void {
    this.enabled.set(false);
    this.changed.emit({ value: null, valid: true });
  }

  onProviderKey(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = this.provider() === 'osm' ? 'google' : 'osm';
    this.provider.set(next);
    this.emit();
    const target = (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button')[this.providers.indexOf(next)];
    target?.focus();
  }

  emit(): void {
    const value = this.parsed();
    this.changed.emit({ value, valid: value !== null });
  }
}
