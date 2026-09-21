import { Injectable, computed, signal } from '@angular/core';
import { T, type Locale, type UiStrings } from './i18n-strings';

const SUPPORTED: Locale[] = ['ar', 'en'];

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === 'en' ? 'en' : 'ar';
}

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return SUPPORTED.includes(value as Locale);
}

export function dirFor(locale: Locale): 'ltr' | 'rtl' {
  return locale === 'en' ? 'ltr' : 'rtl';
}

@Injectable({ providedIn: 'root' })
export class LocaleService {
  private readonly _locale = signal<Locale>('ar');

  readonly locale = this._locale.asReadonly();
  readonly dir = computed(() => dirFor(this._locale()));
  readonly dict = computed<UiStrings>(() => T[this._locale()]);

  set(locale: Locale): void {
    this._locale.set(locale);
  }
}
