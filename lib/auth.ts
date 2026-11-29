// Pure auth helpers shared by the provider, the form, and the callback (SPEC 13). No React, no Next imports.

export const DEFAULT_NAME = 'PLAYER1';
export const MAX_NAME_LENGTH = 10;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Display name: trimmed, uppercased, capped at 10 characters, PLAYER1 when empty.
export function normalizeName(raw: string): string {
  const name = raw.trim().toUpperCase().slice(0, MAX_NAME_LENGTH);
  return name || DEFAULT_NAME;
}

export function validateEmail(email: string): string | null {
  return EMAIL_PATTERN.test(email.trim()) ? null : 'Enter a valid email address.';
}

// Password rules (SPEC 14). They mirror the Supabase dashboard setting "Password requirements:
// Lowercase, uppercase letters, digits and symbols" and the dashboard "Minimum password length"
// (set to 8). If one changes in the dashboard, change this file too, and the spec.
export const PASSWORD_MIN_LENGTH = 8;

export type PasswordRuleId = 'length' | 'lower' | 'upper' | 'digit' | 'symbol';
export type PasswordRule = { id: PasswordRuleId; met: boolean };

// Symbol is one of the ASCII punctuation characters Supabase lists in its weak_password message
// (SPEC 14). A broader rule (any non-letter, non-digit) accepted characters such as "€", which the
// server refuses. The server list is the authority: if it changes, change this set and the spec.
const SYMBOL_PATTERN = /[!@#$%^&*()_+\-=\[\]{};'\\:"|<>?,./`~]/u;

export function passwordRules(password: string): PasswordRule[] {
  return [
    { id: 'length', met: password.length >= PASSWORD_MIN_LENGTH },
    { id: 'lower', met: /\p{Ll}/u.test(password) },
    { id: 'upper', met: /\p{Lu}/u.test(password) },
    { id: 'digit', met: /\p{Nd}/u.test(password) },
    { id: 'symbol', met: SYMBOL_PATTERN.test(password) },
  ];
}

// Returns the unmet rules. Empty when the password passes.
export function validatePassword(password: string): PasswordRule[] {
  return passwordRules(password).filter((rule) => !rule.met);
}

export function validatePasswordMatch(password: string, confirm: string): string | null {
  return password === confirm ? null : 'Passwords do not match.';
}

// Post-auth redirect target from the ?next= query. Only a single-slash path is accepted.
// Absolute URLs, protocol-relative (//), and backslash variants (/\) fall back to "/" (SPEC 13, open redirect).
export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

// Short, generic copy. Supabase messages are not shown as-is, so account existence is not revealed.
export function authErrorMessage(raw: string): string {
  const message = raw.toLowerCase();
  if (message.includes('invalid login credentials')) return 'Wrong email or password.';
  if (message.includes('session missing') || message.includes('session_not_found')) {
    return 'This link has expired. Request a new one.';
  }
  if (message.includes('should be different'))
    return 'Choose a password different from the old one.';
  if (message.includes('email not confirmed')) return 'Confirm your email first. Check your inbox.';
  if (message.includes('already registered') || message.includes('already exists')) {
    return 'Could not create account. Try signing in.';
  }
  if (message.includes('rate limit') || message.includes('too many')) {
    return 'Too many attempts. Wait a minute and try again.';
  }
  return 'Something went wrong. Try again.';
}
