import type { ApiError } from '../../../core/interceptors/error.interceptor';
import { messageFor } from '../../../core/error-messages';
import type { Locale } from '../../../core/i18n-strings';
import type { PasswordRule } from '../../../core/password-policy';

/**
 * Doc 50 §6.1: an API refusal on the user forms, as messages under the
 * fields it names (amendment 2's codes):
 * - 409 EMAIL_TAKEN → the email field;
 * - 400 WEAK_PASSWORD {field, rule} → the password field, the rule's own text;
 * - 400 VALIDATION_FAILED {issues} → each named field (a too-short
 *   password reads as the length rule).
 * Anything else returns {} and the caller toasts it (409 LAST_ADMIN etc.).
 */
export function userFormErrors(err: ApiError, t: { emailTaken: string; rules: Record<PasswordRule, string> }, locale: Locale): Record<string, string> {
  const body = (err.error ?? {}) as { code?: string; field?: string; rule?: string; issues?: { path?: unknown[] }[] };
  const code = err.code ?? body.code;
  if (code === 'EMAIL_TAKEN') return { email: t.emailTaken };
  if (code === 'WEAK_PASSWORD') {
    const rule = body.rule as PasswordRule | undefined;
    return { password: (rule && t.rules[rule]) || messageFor(code, locale) };
  }
  if (code === 'VALIDATION_FAILED' && Array.isArray(body.issues)) {
    const out: Record<string, string> = {};
    for (const issue of body.issues) {
      const field = issue.path?.[0];
      if (typeof field !== 'string') continue;
      out[field] = field === 'password' ? t.rules.length : messageFor(code, locale);
    }
    return out;
  }
  return {};
}
