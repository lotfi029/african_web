/**
 * Shared types for the kernel `CollectionTable`/`InlineEditor` pair (plan
 * B3) — every one of B4's ~14 configs / ~18 screens is a thin component
 * that supplies a `ColumnDef[]`/`FieldDef[]` pair plus a couple of
 * collection-specific callbacks, not a hand-rolled table+form.
 */

import type { ImgKind } from '../../../shared/ui/img/img.component';

export interface KernelRow {
  id: string;
  isPublished?: boolean;
  sortOrder?: number;
}

/** One table/card column. `value` reads straight off the row; `mono` mirrors
 * the prototype's `.mono` styling for codes/dates/counts. */
export interface ColumnDef<T> {
  /** Doc 50 §5.2: draw this channel icon key before the value. */
  channelIcon?: (row: T) => string;
  label: string;
  value: (row: T) => string;
  mono?: boolean;
  /** Shown as the row-card's heading in <760px stacked mode instead of a
   * labeled field — exactly one column should set this. */
  isPrimary?: boolean;
  /** Plan P5, screenshot 12: a second line under the primary column's
   * value — the library table's English subtitle under the Arabic title.
   * Only read on the column with `isPrimary`; ignored elsewhere. */
  secondary?: (row: T) => string | null | undefined;
  /** Doc 46 F4: a small chip after the value (the licences table's «أساسي»);
   * nothing renders when it returns null. */
  badge?: (row: T) => string | null | undefined;
}

/** Doc 46 F4: an extra per-row button before Edit (licences' «اجعله
 * الأساسي»). Optional on the table; screens that pass none are unchanged. */
export interface RowActionDef<T> {
  label: string;
  run: (row: T) => void;
  hidden?: (row: T) => boolean;
  disabled?: (row: T) => boolean;
  /** Tooltip, e.g. why the action is disabled. */
  hint?: (row: T) => string | null;
}

/** Plan P5 — an optional thumbnail column, rendered before every other
 * column via `<app-img>` inside `.tbl .th` (already styled in
 * admin.css). `publicId` is whatever `AssetLookupService.byId(row's
 * cover asset id)?.publicId` resolves to — `ImgComponent` already
 * renders its own placeholder art when that's null/undefined, so a
 * screen with no cover yet needs no special case here. */
export interface ThumbnailDef<T> {
  publicId: (row: T) => string | null | undefined;
  alt: (row: T) => string;
  /** The fallback tile's glyph when there is no image (doc 50 §1.3). */
  kind?: (row: T) => ImgKind;
}

/** `hidden`: no control in the form, but its value is sent — a screen sets it itself (doc 50 §5.2's icon picker). */
export type FieldKind = 'text' | 'textarea' | 'markdown' | 'select' | 'checkbox' | 'number' | 'date' | 'asset' | 'readonly' | 'hidden';

export interface FieldOption {
  value: string;
  label: string;
}

/**
 * One editor form field. `kind:'asset'` renders as a plain asset-id text
 * input until plan B5 lands the real picker dialog — the field
 * *definitions* here don't change when that happens, only
 * `inline-editor.component.ts`'s rendering of that one `kind`.
 */
/** A `validate` result: a message, optionally pinned under one field. */
export type ValidationResult = string | { field: string; message: string } | null;

export interface FieldDef {
  name: string;
  label: string;
  kind: FieldKind;
  dir?: 'ltr' | 'rtl' | 'auto';
  required?: boolean;
  options?: FieldOption[];
  full?: boolean;
  hint?: string;
  placeholder?: string;
  /** `kind:'asset'` only — restricts the picker to one file kind (plan
   * B5). Undefined shows both images and PDFs. */
  assetKind?: 'image' | 'pdf';
  /** `text`/`textarea`: show a live `n / max` counter (doc 50 §2.6, §3.4).
   * Advisory unless `enforceMax` — then the browser stops typing at `max`. */
  maxLength?: number;
  enforceMax?: boolean;
  /** AFRICA-FIX H6: `maxLength` is a suggestion only (the API has no limit) —
   * a counter, never a refusal. Without it, `maxLength` is the API DTO's own
   * `.max()` and the editor refuses a longer value before sending it. */
  maxAdvisory?: boolean;
  /** A heading the editor shows above the first field of each run of the same group (doc 50 §3.4). */
  group?: string;
}

/**
 * Renumbers `sortOrder` 1..n for exactly the sibling subset passed in
 * (plan B3: reorder is always scoped — members within one body, about
 * items within one kind, etc. — never the whole collection at once) and
 * swaps the target row with its neighbour in `dir`. Returns `null` if the
 * move would go out of bounds (caller disables the button in that case,
 * this is the defensive fallback). The returned array is exactly the
 * bare-array body `AdminApiService.reorder()` expects.
 */
export function swapSortOrder<T extends KernelRow>(siblings: T[], rowId: string, dir: -1 | 1): { id: string; sortOrder: number }[] | null {
  const ordered = [...siblings].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const i = ordered.findIndex((r) => r.id === rowId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ordered.length) return null;
  [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  return ordered.map((r, idx) => ({ id: r.id, sortOrder: idx + 1 }));
}

/** Builds a create/update body from `fields`' own names — an explicit
 * allow-list per plan B3's gotcha ("never a shallow spread of the fetched
 * row"), since every write DTO is `.strict()` and a stray field like
 * `createdAt` or `slug` would 400. `readonly`-kind fields are never sent. */
export function buildBody(draft: Record<string, unknown>, fields: FieldDef[], opts: { partial?: boolean } = {}): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === 'readonly') continue;
    // AFRICA-PERF-2.6: on an edit (a PATCH), a field the draft never had is
    // left out, never sent as null — a draft built from a list row that
    // lacks a long text column must not erase it. A field the editor cleared
    // is '' (or null), not missing, and still clears.
    if (opts.partial && !(field.name in draft)) continue;
    const raw = draft[field.name];
    if (field.kind === 'number') {
      body[field.name] = raw === '' || raw === null || raw === undefined ? undefined : Number(raw);
    } else if (field.kind === 'checkbox') {
      body[field.name] = Boolean(raw);
    } else {
      body[field.name] = raw === '' ? null : (raw ?? null);
    }
  }
  return body;
}
