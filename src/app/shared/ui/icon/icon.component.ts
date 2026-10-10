import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';

/**
 * Ported verbatim from homeafrican-site/src/05-core.js's `icon` object (the
 * `svgi()` stroke-icon set, 24-grid). Replaces the Unicode-glyph
 * placeholders (▶, 📄, ◆◈◇◉◐◑) used during the initial build — those render
 * differently per platform/font and often fall back to emoji, breaking the
 * premise that this is a port of an approved design, not a redesign.
 */
const STROKE_ICONS = {
  audio: '<path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2.5"/><path d="M16 10.5 22 7v10l-6-3.5z"/>',
  podcast: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m4 17 5-5 4 4 3-2 4 4"/>',
  doc: '<path d="M6 2h7l5 5v15H6z"/><path d="M13 2v5h5"/><path d="M9 13h6M9 17h4"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.4 4-7 8-7s7.2 2.6 8 7"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-4 3.4-6 6.5-6s5.8 2 6.5 6"/><path d="M17 5.5a3 3 0 0 1 0 6M18.5 20c-.3-2-.9-3.6-1.8-4.7"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  plan: '<path d="M4 4h16v16H4z"/><path d="M8 12h8M8 8h8M8 16h5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shield: '<path d="M12 3l8 3.5V12c0 5-3.4 8.6-8 9.5C7.4 20.6 4 17 4 12V6.5z"/><path d="m9 12 2 2 4-4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.7 5.7 3.7 9S14.5 18.3 12 21c-2.5-2.7-3.7-5.7-3.7-9S9.5 5.7 12 3z"/>',
  mail: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  heart: '<path d="M12 20s-7-4.3-7-9.3A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.7c0 5-7 9.3-7 9.3z"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.5 12a7.5 7.5 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2-1.2L14.7 3H9.3l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7.5 7.5 0 0 0 0 2.5l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h5.4l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.3z"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20H4z"/><path d="M10 20v-6h4v6"/>',
  file: '<path d="M6 2h7l5 5v15H6z"/><path d="M13 2v5h5"/>',
  msg: '<path d="M4 5h16v11H8l-4 4z"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  // Doc 50 §3.2: member contact lines.
  phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.3a11 11 0 0 0 5.7 5.7l1.3-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
  // Doc 50 §7.2: the store button.
  bag: '<path d="M5 8h14l-1.2 13H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
  // docs/42 §2: added in one go for Phases 1, 4 and 5 (logout, the theme
  // toggle, the Beneficiaries PDF/share rows). Same 24-grid stroke style.
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M4 20h16"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  // Doc 46 D2: admin nav group icons and the search box's glyph/clear.
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7.5h8"/>',
  scale: '<path d="M12 3v18M7 21h10M5 7h14"/><path d="m5 7-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
} as const;

// play/pause are filled glyphs in the source, not part of the stroke set.
const FILL_ICONS = {
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  pause: '<rect x="7" y="5" width="4" height="14" rx="1"/><rect x="13" y="5" width="4" height="14" rx="1"/>',
} as const;

export type IconName = keyof typeof STROKE_ICONS | keyof typeof FILL_ICONS;

// Runtime companion to the IconName type, for call sites that need to
// validate a *string* against the set (plan C5) — about_items.icon comes
// off the wire as a bare `string | null`, constrained by a backend column
// check rather than by this union, so a value this app doesn't recognise
// yet is a real possibility to guard against, not a type-system-only
// concern.
export const ICON_NAMES: ReadonlySet<IconName> = new Set([...Object.keys(STROKE_ICONS), ...Object.keys(FILL_ICONS)] as IconName[]);

// The two wrappers the icon markup above gets dropped into. Kept as
// strings rather than as a template `<svg>` element for the reason spelled
// out on `markup` below.
const STROKE_OPEN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const FILL_OPEN = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">';

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The whole `<svg>` is written into the *host* element, and the template
  // is empty. This is not a style choice — it is the only arrangement that
  // survives server-side rendering.
  //
  // This component used to render `<svg [innerHTML]="markup()">` with just
  // the inner `<path>`/`<circle>`/`<rect>` markup bound onto it. In the
  // browser that works; under SSR it throws `Error: NotYetImplemented` on
  // every single icon, once per render. domino (the DOM
  // @angular/platform-server renders into) only implements the `innerHTML`
  // *setter* on `HTMLElement`; every other element — including everything
  // in the SVG namespace — inherits `Element.prototype.innerHTML`, whose
  // setter is domino's `nyi` stub. Angular catches the throw per view, so
  // the page still returned 200 and the icons appeared after hydration —
  // which is exactly why it went unnoticed: the server HTML contained a
  // bare self-closing `<svg viewBox="0 0 24 24" .../>` with no children at
  // all. Every icon was missing from the first paint, from the no-JS
  // rendering, and from anything a crawler sees.
  //
  // The host element is `<app-icon>`, an unknown tag, which domino creates
  // as an `HTMLUnknownElement` — an `HTMLElement` subclass, so the real
  // setter applies — and its HTML fragment parser applies the standard
  // foreign-content rules, putting the `<svg>` and its children in the SVG
  // namespace correctly. Verified against domino directly, not assumed.
  //
  // The resulting DOM is `app-icon > svg > path`, byte-for-byte what the
  // previous template produced in the browser, so nothing downstream
  // (`.ic > svg` and friends in styles/components.css) sees a change.
  host: { '[innerHTML]': 'markup()' },
  template: '',
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly name = input.required<IconName>();

  private readonly filled = computed(() => this.name() === 'play' || this.name() === 'pause');

  // The icon set is a fixed, hand-authored constant (never user data), so
  // bypassing sanitization here is for embedding trusted static markup —
  // not the same class of concern as D-12's provider-iframe rule. It also
  // has to be bypassed rather than merely trusted: Angular's HTML sanitizer
  // strips SVG elements outright.
  readonly markup = computed<SafeHtml>(() => {
    const name = this.name();
    const inner =
      (STROKE_ICONS as Record<string, string>)[name] ?? (FILL_ICONS as Record<string, string>)[name] ?? '';
    if (!inner) return this.sanitizer.bypassSecurityTrustHtml('');
    const open = this.filled() ? FILL_OPEN : STROKE_OPEN;
    return this.sanitizer.bypassSecurityTrustHtml(`${open}${inner}</svg>`);
  });
}
