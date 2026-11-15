/**
 * Shared look of the /about and /about/vision pages: a tinted hero band in
 * the association's teal, then content cards on the page surface. Only
 * design tokens (tokens.css), so the dark theme follows for free.
 */
export const ABOUT_PAGE_STYLES = `
  .ab-hero {
    position: relative;
    overflow: hidden;
    color: #fff;
    background:
      radial-gradient(120% 140% at 100% 0%, color-mix(in srgb, var(--sand) 38%, transparent) 0%, transparent 55%),
      linear-gradient(135deg, var(--teal) 0%, color-mix(in srgb, var(--teal) 70%, #000) 100%);
    padding: 56px 0 64px;
  }
  .ab-hero::after {
    content: '';
    position: absolute;
    inset: auto -10% -60% auto;
    width: 420px;
    aspect-ratio: 1;
    border-radius: 50%;
    border: 56px solid color-mix(in srgb, #fff 7%, transparent);
    pointer-events: none;
  }
  :host-context([dir='rtl']) .ab-hero::after { inset: auto auto -60% -10%; }
  .ab-hero .wrap { position: relative; z-index: 1; }
  .ab-hero .crumbs, .ab-hero .crumbs a { color: color-mix(in srgb, #fff 80%, transparent); }
  .ab-hero .crumbs a:hover { color: #fff; }
  .ab-eyebrow {
    display: inline-block;
    margin-top: 18px;
    font-size: 0.85rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    padding: 4px 12px;
    border-radius: 999px;
    background: color-mix(in srgb, #fff 14%, transparent);
  }
  .ab-hero h1 { color: #fff; margin: 12px 0 10px; font-size: clamp(1.9rem, 4vw, 2.8rem); line-height: 1.25; }
  .ab-hero .ab-lede { max-width: 62ch; font-size: 1.12rem; line-height: 1.85; margin: 0; color: color-mix(in srgb, #fff 88%, transparent); }

  .ab-section { padding: 56px 0 0; }
  .ab-section:last-child { padding-bottom: 72px; }
  .ab-head { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 22px; }
  .ab-head h2 { margin: 0; font-size: clamp(1.4rem, 2.6vw, 1.8rem); color: var(--heading); }
  .ab-head h2::after {
    content: '';
    display: block;
    width: 44px;
    height: 3px;
    margin-top: 10px;
    border-radius: 3px;
    background: var(--sand);
  }

  .ab-card {
    border: 1px solid var(--line);
    border-radius: var(--r2);
    background: var(--surface);
    box-shadow: var(--sh-1);
    padding: 24px;
  }
  .ab-card h3 { margin: 0 0 8px; font-size: 1.12rem; color: var(--heading); }
  .ab-card p { margin: 0; color: var(--text-2); line-height: 1.85; }

  .ab-quote {
    position: relative;
    border-radius: var(--r3, var(--r2));
    padding: 30px 28px 28px;
    background: color-mix(in srgb, var(--accent) 8%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line));
  }
  .ab-quote::before {
    content: '\\201D';
    position: absolute;
    inset-block-start: -6px;
    inset-inline-end: 18px;
    font-size: 5.5rem;
    line-height: 1;
    font-family: Georgia, serif;
    color: color-mix(in srgb, var(--accent) 30%, transparent);
  }
  .ab-quote .ab-kicker { display: block; font-size: 0.85rem; font-weight: 700; color: var(--accent); margin-bottom: 8px; }
  .ab-quote h3 { margin: 0 0 8px; font-size: clamp(1.2rem, 2.4vw, 1.5rem); line-height: 1.6; color: var(--heading); }
  .ab-quote p { margin: 0; color: var(--text-2); line-height: 1.9; font-size: 1.04rem; }

  .ab-more { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; color: var(--accent); font-weight: 600; text-decoration: none; }
  .ab-more:hover { text-decoration: underline; }

  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; }
  }
`;
