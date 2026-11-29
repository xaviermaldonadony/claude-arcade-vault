'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { PasswordRules } from '@/components/password-rules';
import { PASSWORD_MIN_LENGTH, validatePassword, validatePasswordMatch } from '@/lib/auth';

// New-password form for a reset link (SPEC 13). The callback has already created the recovery session.
export function UpdatePasswordForm() {
  const router = useRouter();
  const { user, ready, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Set by a failed submit: marks the password field and the unmet rules (SPEC 14).
  const [passwordFailed, setPasswordFailed] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setPasswordFailed(false);

    // Rules fail: no updateUser request is sent.
    if (validatePassword(password).length > 0) {
      setPasswordFailed(true);
      return setError('PASSWORD DOES NOT MEET THE RULES');
    }
    const mismatch = validatePasswordMatch(password, confirm);
    if (mismatch) return setError(mismatch);

    setPending(true);
    const message = await updatePassword(password);
    setPending(false);
    if (message) return setError(message);
    router.push('/');
  };

  const linkExpired = ready && !user;

  return (
    <div className="av-auth-wrap">
      <div className="auth-card">
        <div className="auth-header">
          <div className="mark"></div>
          <h2 className="neon-cyan">NEW PASSWORD</h2>
          <div
            className="mono"
            style={{
              fontSize: 11,
              color: 'var(--ink-faint)',
              letterSpacing: '0.16em',
              marginTop: 6,
            }}
          >
            SYSTEM ACCESS · v2.6
          </div>
        </div>

        {linkExpired ? (
          <>
            <div
              role="alert"
              className="mono"
              style={{ fontSize: 12, color: 'var(--pink, #ff5fa2)', marginTop: 8 }}
            >
              &gt; This link has expired. Request a new one.
            </div>
            <Link
              href="/auth"
              className="btn ghost"
              style={{ width: '100%', marginTop: 16, textAlign: 'center' }}
            >
              BACK TO SIGN IN
            </Link>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <div className={`field${passwordFailed ? ' is-error' : ''}`}>
              <label htmlFor="auth-new-password">New password</label>
              <input
                id="auth-new-password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`${PASSWORD_MIN_LENGTH}+ characters`}
              />
              <PasswordRules password={password} failed={passwordFailed} />
            </div>
            <div className="field">
              <label htmlFor="auth-confirm-password">Confirm password</label>
              <input
                id="auth-confirm-password"
                name="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="mono"
                style={{ fontSize: 12, color: 'var(--pink, #ff5fa2)', marginTop: 8 }}
              >
                &gt; {error}
              </div>
            )}

            <button
              className="btn lg"
              type="submit"
              disabled={pending || !ready}
              style={{ width: '100%', marginTop: 8 }}
            >
              {pending ? 'PLEASE WAIT…' : 'SAVE PASSWORD'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
