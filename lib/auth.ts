// Pure auth helpers shared by the provider, the form, and the callback (SPEC 13). No React, no Next imports.

export const DEFAULT_NAME = 'PLAYER1';
export const MAX_NAME_LENGTH = 10;
export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Display name: trimmed, uppercased, capped at 10 characters, PLAYER1 when empty.
export function normalizeName(raw: string): string {
  const name = raw.trim().toUpperCase().slice(0, MAX_NAME_LENGTH);
  return name || DEFAULT_NAME;
}

export function validateEmail(email: string): string | null {
  return EMAIL_PATTERN.test(email.trim()) ? null : 'Enter a valid email address.';
}

export function validatePassword(password: string): string | null {
  return password.length >= MIN_PASSWORD_LENGTH
    ? null
    : `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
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
