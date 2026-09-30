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
