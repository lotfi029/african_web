/**
 * C5 (docs/39 P2 item 13): africa_api's global validation filter
 * (common/filters/http-exception.filter.ts) puts a Zod `issues` array on
 * a 400's problem+json body — confirmed live against the local API
 * (repos/africa_api) with a real bad PUT to /admin/mail/settings:
 *
 *   { ..., "issues": [{ "path": ["port"], "message": "Too big: ..." }, ...] }
 *
 * `path` does carry the field name (this app's forms are all flat DTOs,
 * so `path[0]` is enough — there's no nested object field to reach for).
 * `message` itself is a raw, English, Zod-internal string ("Too big:
 * expected number to be <=65535") — never shown as-is; each form renders
 * one fixed, localized `admin.invalidField` line under any field this
 * flags, the same way for every field regardless of which Zod check
 * actually failed.
 */
interface ApiValidationIssue {
  path?: unknown[];
  code?: unknown;
  maximum?: unknown;
  keys?: unknown;
}

export function fieldErrorsFrom(errorBody: unknown): ReadonlySet<string> {
  const fields = new Set<string>();
  // Doc 45 §E: a problem that names one field outright (409
  // MANAGED_BY_LICENCE, PUBLISH_BLOCKED…) carries it as `field`.
  const field = (errorBody as { field?: unknown } | null)?.field;
  if (typeof field === 'string') fields.add(field);
  const issues = (errorBody as { issues?: ApiValidationIssue[] } | null)?.issues;
  if (!Array.isArray(issues)) return fields;
  for (const issue of issues) {
    const field = issue.path?.[0];
    if (typeof field === 'string') fields.add(field);
  }
  return fields;
}

/**
 * AFRICA-FIX H6: a 400 VALIDATION_FAILED explained, instead of one generic
 * line under every flagged field. The API passes Zod's issues through raw
 * (`common/filters/http-exception.filter.ts`), e.g.
 *
 *   { code: 'too_big', maximum: 600, path: ['briefAr'], … }
 *   { code: 'unrecognized_keys', keys: ['slug', 'showOnHome'], path: [] }
 *
 * - `too_big` on a field the form has: pinned under that field, with the limit.
 * - `unrecognized_keys`: the form sent a field the API's strict DTO doesn't
 *   know (the 7-9 Oct partner 400s, a web deployed ahead of its API) — shown
 *   at the foot of the form, naming the keys, since no field owns them.
 * - any other issue whose field isn't on this form: at the foot, named.
 * Issues on a field the form has, other than `too_big`, are left to the
 * form's generic per-field line (`fieldErrorsFrom` still flags them).
 */
export interface IssueTexts {
  tooLong: (max: number) => string;
  unknownKeys: (keys: string[]) => string;
  invalidNamed: (name: string) => string;
}

export interface IssueReport {
  /** Field name → message to show under it. */
  fields: Record<string, string>;
  /** Messages for the foot of the form. */
  form: string[];
}

export function issueReport(errorBody: unknown, formFields: ReadonlySet<string>, t: IssueTexts): IssueReport {
  const report: IssueReport = { fields: {}, form: [] };
  const issues = (errorBody as { issues?: ApiValidationIssue[] } | null)?.issues;
  if (!Array.isArray(issues)) return report;
  for (const issue of issues) {
    if (issue.code === 'unrecognized_keys') {
      const keys = Array.isArray(issue.keys) ? issue.keys.filter((k): k is string => typeof k === 'string') : [];
      if (keys.length) report.form.push(t.unknownKeys(keys));
      continue;
    }
    const name = issue.path?.[0];
    if (typeof name === 'string' && formFields.has(name)) {
      if (issue.code === 'too_big' && typeof issue.maximum === 'number') report.fields[name] = t.tooLong(issue.maximum);
      continue;
    }
    report.form.push(t.invalidNamed(typeof name === 'string' ? name : '—'));
  }
  report.form = [...new Set(report.form)];
  return report;
}

/** The length the API checks: Zod's `.max()` counts UTF-16 code units of the trimmed value (`optionalText` trims first). */
export function apiLength(value: unknown): number {
  return typeof value === 'string' ? value.trim().length : 0;
}
