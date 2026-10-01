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
  /** `noindex` for previews and unlaunched pages; omitted means indexable. */
  robots?: 'noindex';
  /** Defaults to `website`. */
  ogType?: 'website' | 'article';
  /** ISO date, emitted as `article:published_time` (with `ogType: 'article'`). */
  publishedTime?: string;
  /** One JSON-LD object, written to a single `<script id="seo-ld">`. */
  jsonLd?: Record<string, unknown>;
  /** Paths (same shape as `path`, query string allowed) of the neighbouring pages of a paginated list. */
  prev?: string | null;
  next?: string | null;
}

const JSON_LD_ID = 'seo-ld';

/**
 * JSON for a `<script>` body: `<` is escaped so a value containing
 * `</script>` (a title, an excerpt) can never close the element early.
 */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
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
    this.setTag('property', 'og:type', input.ogType ?? 'website');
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

    // Doc 50: every optional field is cleared when a call doesn't set it,
    // so a preview's noindex or an article's JSON-LD never leaks onto the
    // next page of the same SPA session (same reasoning as og:image above).
    if (input.publishedTime && input.ogType === 'article') {
      this.setTag('property', 'article:published_time', input.publishedTime);
    } else {
      this.meta.removeTag('property="article:published_time"');
    }
    if (input.robots) {
      this.setTag('name', 'robots', input.robots);
    } else {
      this.meta.removeTag('name="robots"');
    }
    this.setJsonLd(input.jsonLd ?? null);
    this.setOptionalLink('prev', input.prev ? `${environment.siteOrigin}/${input.locale}${input.prev}` : null);
    this.setOptionalLink('next', input.next ? `${environment.siteOrigin}/${input.locale}${input.next}` : null);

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

  /** For a page that has already called `set()` and only learns later that it shouldn't be indexed. */
  setRobots(robots: 'noindex' | null): void {
    if (robots) this.setTag('name', 'robots', robots);
    else this.meta.removeTag('name="robots"');
  }

  private setJsonLd(data: Record<string, unknown> | null): void {
    const existing = this.document.getElementById(JSON_LD_ID);
    if (!data) {
      existing?.remove();
      return;
    }
    const el = existing ?? this.document.createElement('script');
    el.id = JSON_LD_ID;
    el.setAttribute('type', 'application/ld+json');
    el.textContent = jsonLdText(data);
    if (!existing) this.document.head.appendChild(el);
  }

  private setOptionalLink(rel: 'prev' | 'next', href: string | null): void {
    const el = this.document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (href) this.setLink(rel, href);
    else el?.remove();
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
