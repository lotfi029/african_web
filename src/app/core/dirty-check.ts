// Shared by inline-editor.component.ts (B3, docs/39 P1 item 7) and C5's two
// long forms (settings-form/mail-settings, docs/39 P2 item 13) — a stable
// snapshot of a draft object to compare against for an unsaved-changes
// guard. Two things a plain `JSON.stringify(draft)` wouldn't give: key
// order doesn't matter (an object rebuilt via a spread can enumerate keys
// in a different order than the one it started with, which would make an
// untouched form look dirty), and `''`/`null`/`undefined` all count as the
// same "nothing here" value (so clearing a field and leaving it empty
// isn't itself a change worth guarding against).
function normalizeForDirtyCheck(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return null;
  if (Array.isArray(value)) return value.map(normalizeForDirtyCheck);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) out[key] = normalizeForDirtyCheck(obj[key]);
    return out;
  }
  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(normalizeForDirtyCheck(value));
}
