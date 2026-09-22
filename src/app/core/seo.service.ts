import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';
import type { Locale } from './i18n-strings';

export interface SeoInput {
  title: string;
  description: string;
  /** Path without the leading `/:lang` segment, e.g. `/library/audios`. */
  path: string;
  locale: Locale;
  image?: string;
}

// The default locale a locale-agnostic visitor (or crawler ignoring
// hreflang) should land on — matches app.routes.ts's own `redirectTo: 'ar'`
// on both the bare root and the unmatched-top-level-path routes.
const DEFAULT_LOCALE: Locale = 'ar';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly titleSvc = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  set(input: SeoInput): void {
    const canonical = `${environment.siteOrigin}/${input.locale}${input.path}`;
    const altLocale: Locale = input.locale === 'ar' ? 'en' : 'ar';
    const altHref = `${environment.siteOrigin}/${altLocale}${input.path}`;
    const defaultHref = `${environment.siteOrigin}/${DEFAULT_LOCALE}${input.path}`;

    this.titleSvc.setTitle(input.title);
    this.setTag('name', 'description', input.description);
    this.setTag('property', 'og:title', input.title);
    this.setTag('property', 'og:description', input.description);
    this.setTag('property', 'og:type', 'website');
    this.setTag('property', 'og:url', canonical);
    // Explicitly removed, not just conditionally set (plan L6): no
    // caller passes `image` today (verified — every seo.set() call site
    // omits it), so this is a no-op in practice right now, but
    // `Meta.updateTag` only ever adds/updates a tag, never removes one —
    // the moment a future page starts passing an image, every page
    // visited afterwards in the same SPA session would keep showing it
    // without this. A site-wide default image is a separate, real
    // content dependency (a 1200x630 asset) this doesn't invent.
    if (input.image) {
      this.setTag('property', 'og:image', input.image);
    } else {
      this.meta.removeTag('property="og:image"');
    }

    this.setLink('canonical', canonical);
    this.setAlternate(input.locale, canonical);
    this.setAlternate(altLocale, altHref);
    // plan W4-2: x-default was missing entirely — the hreflang a crawler
    // (or a browser ignoring both language tags) falls back to. Same URL
    // as the 'ar' alternate above, since that IS the default locale
    // (app.routes.ts redirects both '' and an unrecognised top-level path
    // to it), not a third distinct page.
    this.setAlternate('x-default', defaultHref);
  }

  private setTag(attr: 'name' | 'property', value: string, content: string): void {
    this.meta.updateTag({ [attr]: value, content } as Record<string, string>);
  }

  private setLink(rel: string, href: string): void {
    let el = this.document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!el) {
      el = this.document.createElement('link');
      el.setAttribute('rel', rel);
      this.document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }

  private setAlternate(hreflang: Locale | 'x-default', href: string): void {
    let el = this.document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hreflang}"]`);
    if (!el) {
      el = this.document.createElement('link');
      el.setAttribute('rel', 'alternate');
      el.setAttribute('hreflang', hreflang);
      this.document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }
}
