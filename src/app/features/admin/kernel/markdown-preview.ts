/**
 * A small, self-contained markdown -> HTML converter for the admin
 * editor's live preview only (plan B3's `mdEditor`/FR-M-04) — ported from
 * homeafrican-site/src/05-core.js:83-95's approved `md()`. What actually
 * gets saved is the raw markdown text the admin typed; the backend does
 * its own real markdown render + sanitisation for the public meeting
 * detail response (`api-types.public.ts`'s `resolutions` field) — this
 * preview exists only so the admin can see roughly what that will look
 * like while writing it, and is bound through `[innerHTML]` with no
 * sanitizer bypass, same as every other unsanitised bind in this app.
 */
function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:|\/)[^)]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function mdPreview(src: string | null | undefined): string {
  if (!src) return '';
  const blocks = escapeHtml(src)
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      if (/^###\s/.test(b)) return `<h3>${inline(b.replace(/^###\s/, ''))}</h3>`;
      if (/^##?\s/.test(b)) return `<h2>${inline(b.replace(/^##?\s/, ''))}</h2>`;
      if (/^&gt;\s?/m.test(b)) return `<blockquote>${inline(b.replace(/^&gt;\s?/gm, ''))}</blockquote>`;
      if (/^[-*]\s/m.test(b))
        return `<ul>${b
          .split('\n')
          .filter((l) => /^[-*]\s/.test(l))
          .map((l) => `<li>${inline(l.replace(/^[-*]\s/, ''))}</li>`)
          .join('')}</ul>`;
      if (/^\d+\.\s/m.test(b))
        return `<ol>${b
          .split('\n')
          .filter((l) => /^\d+\.\s/.test(l))
          .map((l) => `<li>${inline(l.replace(/^\d+\.\s/, ''))}</li>`)
          .join('')}</ol>`;
      return `<p>${inline(b.replace(/\n/g, '<br>'))}</p>`;
    });
  return blocks.join('');
}
