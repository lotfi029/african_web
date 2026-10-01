/**
 * Doc 50 §6.1: the API's password policy (african_api
 * src/auth/password-policy.ts, doc 49 §5), checked as the admin types, so
 * most refusals never reach the server. The server still decides; its
 * `400 WEAK_PASSWORD {rule}` maps to the same messages.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRule = 'length' | 'repeated_char' | 'contains_identity' | 'common';

const COMMON_PREFIXES = ['password', 'passw0rd', 'p@ssw0rd', 'qwerty', 'azerty', 'admin', 'letmein', 'welcome', 'iloveyou', '12345678', '87654321', 'abc12345'];
const SITE_NAMES = ['homeafrican', 'darafrica', 'africanhome'];
const MIN_IDENTITY_FRAGMENT = 4;

export interface PasswordIdentity {
  name?: string | null;
  email?: string | null;
}

function identityFragments(identity: PasswordIdentity): string[] {
  const fragments: string[] = [];
  const local = identity.email?.split('@')[0]?.toLowerCase();
  if (local) fragments.push(local);
  const name = identity.name?.toLowerCase().trim();
  if (name) {
    fragments.push(name.replace(/\s+/g, ''));
    fragments.push(...name.split(/\s+/));
  }
  return fragments.filter((f) => f.length >= MIN_IDENTITY_FRAGMENT);
}

/** Every rule with whether it passes — the checklist under the field. */
export function passwordChecks(password: string, identity: PasswordIdentity): { rule: PasswordRule; ok: boolean }[] {
  const lower = password.toLowerCase();
  const compact = lower.replace(/[\s_.-]/g, '');
  const length = [...password].length;
  return [
    { rule: 'length', ok: length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH },
    { rule: 'repeated_char', ok: password.length > 0 && !/^(.)\1*$/su.test(password) },
    { rule: 'contains_identity', ok: password.length > 0 && !identityFragments(identity).some((f) => lower.includes(f)) },
    { rule: 'common', ok: password.length > 0 && !COMMON_PREFIXES.some((p) => compact.startsWith(p)) && !SITE_NAMES.some((n) => compact.includes(n)) },
  ];
}

/** The first rule broken, or null when the API would accept it. */
export function passwordProblem(password: string, identity: PasswordIdentity): PasswordRule | null {
  return passwordChecks(password, identity).find((c) => !c.ok)?.rule ?? null;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_=+';

/**
 * A 16-character password from `crypto.getRandomValues` (rejection
 * sampling, so every character is equally likely), retried until it passes
 * the policy for this user.
 */
export function generatePassword(identity: PasswordIdentity, length = 16, random: (buf: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (b) => crypto.getRandomValues(b)): string {
  const limit = 256 - (256 % ALPHABET.length);
  for (;;) {
    let out = '';
    while (out.length < length) {
      for (const byte of random(new Uint8Array(length * 2))) {
        if (byte < limit && out.length < length) out += ALPHABET[byte % ALPHABET.length];
      }
    }
    if (!passwordProblem(out, identity)) return out;
  }
}
