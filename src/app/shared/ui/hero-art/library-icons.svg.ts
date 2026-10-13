/**
 * W4 (design G): the library icon tile behind the home hero — open book,
 * reed pen, headphones, microphone, video, image, globe, speech bubble,
 * document. Copied verbatim from the prototype (designs/darafrica-variants.html,
 * `TILES.b`). Black strokes on transparent: it is used as a CSS mask, and
 * the colour comes from `--art-ink` (components.css, `.hero-art-icons`).
 */
export const LIBRARY_ICON_TILE = `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260' fill='none' stroke='#000' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'><g transform='translate(18 22)'><path d='M0 6c8-4 18-4 26 0v26c-8-4-18-4-26 0z'/><path d='M26 6c8-4 18-4 26 0v26c-8-4-18-4-26 0z'/><path d='M6 13h14M6 19h14M32 13h14M32 19h14'/></g><g transform='translate(118 14) rotate(28)'><path d='M0 0l6 34-6 8-6-8z'/><path d='M0 18v12'/></g><g transform='translate(180 30)'><path d='M0 22v-6a18 18 0 0 1 36 0v6'/><rect x='-2' y='20' width='9' height='15' rx='3'/><rect x='29' y='20' width='9' height='15' rx='3'/></g><g transform='translate(36 112)'><rect x='0' y='0' width='14' height='24' rx='7'/><path d='M-6 16a13 13 0 0 0 26 0M7 29v8M1 37h12'/></g><g transform='translate(110 104)'><rect x='0' y='0' width='44' height='32' rx='7'/><path d='M18 9v14l11-7z'/></g><g transform='translate(196 108)'><rect x='0' y='0' width='40' height='30' rx='4'/><path d='M3 26l11-12 9 9 6-6 9 9'/><circle cx='29' cy='9' r='3'/></g><g transform='translate(40 200)'><circle cx='16' cy='16' r='16'/><path d='M0 16h32M16 0c-7 8-7 24 0 32M16 0c7 8 7 24 0 32'/></g><g transform='translate(122 196)'><path d='M0 4a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H14l-8 7v-7H4a4 4 0 0 1-4-4z'/><path d='M9 10h24M9 16h16'/></g><g transform='translate(204 196)'><rect x='0' y='6' width='26' height='28' rx='3'/><path d='M6 6V2h18v4M7 16h12M7 22h12M7 28h8'/></g></svg>`;

/** The tile's edge in CSS pixels; the mask repeats at this size. */
export const LIBRARY_ICON_TILE_SIZE = 260;

/** `url("data:image/svg+xml,…")` for the tile, encoded once. */
export const LIBRARY_ICONS_MASK_URL = `url("data:image/svg+xml,${encodeURIComponent(LIBRARY_ICON_TILE)}")`;
