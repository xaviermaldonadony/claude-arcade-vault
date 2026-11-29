'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth, type OAuthProvider } from '@/components/auth-provider';
import { PasswordRules } from '@/components/password-rules';
import { PASSWORD_MIN_LENGTH, validateEmail, validatePassword } from '@/lib/auth';

type Mode = 'in' | 'up' | 'forgot';

// Real sign-in, registration, password reset, and Google/GitHub sign-in through Supabase Auth (SPEC 13).
export function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const initialError =
    errorParam === 'confirm'
      ? 'That confirmation link is invalid or expired. Try again.'
      : errorParam === 'oauth'
        ? 'Sign-in with that provider was cancelled or failed. Try again.'
        : null;
  const { signIn, signUp, signInWithOAuth, requestPasswordReset } = useAuth();
  const [mode, setMode] = useState<Mode>('in');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Set by a failed CREATE ACCOUNT submit: marks the password field and the unmet rules (SPEC 14).
  const [passwordFailed, setPasswordFailed] = useState(false);

  // On success the browser leaves for the provider, so pending stays set until the page unloads.
  const onOAuth = async (provider: OAuthProvider) => {
    if (pending) return;
    setError(null);
    setNotice(null);
    setPending(true);
    const message = await signInWithOAuth(provider);
    if (message) {
      setPending(false);
      setError(message);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    setPasswordFailed(false);
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setNotice(null);
    setPasswordFailed(false);

    const emailError = validateEmail(email);
    if (emailError) return setError(emailError);

    if (mode === 'forgot') {
      setPending(true);
      const message = await requestPasswordReset(email);
      setPending(false);
      if (message) return setError(message);
      // Same notice for every address, so the form does not reveal which accounts exist.
      setNotice('Check your email for a reset link.');
      return;
    }

    // SIGN IN only needs a password (SPEC 14: older accounts may fail the new rules).
    if (!password) return setError('Enter your password.');
    if (mode === 'up' && validatePassword(password).length > 0) {
      // The request is not sent. The rule list and field show what is missing.
      setPasswordFailed(true);
      return setError('PASSWORD DOES NOT MEET THE RULES');
    }

    setPending(true);
    if (mode === 'in') {
      const message = await signIn(email, password);
      setPending(false);
      if (message) return setError(message);
      router.push('/');
      return;
    }

    const result = await signUp(username, email, password);
    setPending(false);
    if (result.error) return setError(result.error);
    if (result.needsConfirmation) {
      setNotice('Check your email to confirm your account, then sign in.');
      setPassword('');
      return;
    }
    router.push('/');
  };

  const submitLabel = pending
    ? 'PLEASE WAIT…'
    : mode === 'in'
      ? 'ENTER THE VAULT'
      : mode === 'up'
        ? 'SIGN UP & PLAY'
        : 'SEND RESET LINK';

  return (
    <div className="av-auth-wrap">
      <div className="auth-card">
        <div className="auth-header">
          <div className="mark"></div>
          <h2 className="neon-cyan">ARCADE VAULT</h2>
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

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'in' ? 'on' : ''}
            aria-pressed={mode === 'in'}
            onClick={() => switchMode('in')}
          >
            SIGN IN
          </button>
          <button
            type="button"
            className={mode === 'up' ? 'on' : ''}
            aria-pressed={mode === 'up'}
            onClick={() => switchMode('up')}
          >
            CREATE ACCOUNT
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate>
          {mode === 'up' && (
            <div className="field">
              <label htmlFor="auth-username">Username</label>
              <input
                id="auth-username"
                name="username"
                autoComplete="nickname"
                maxLength={10}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="px_kai"
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="player@vault.gg"
            />
          </div>
          {mode !== 'forgot' && (
            <div className={`field${mode === 'up' && passwordFailed ? ' is-error' : ''}`}>
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`${PASSWORD_MIN_LENGTH}+ characters`}
              />
              {mode === 'up' && <PasswordRules password={password} failed={passwordFailed} />}
            </div>
          )}

          {mode === 'in' && (
            <div style={{ textAlign: 'right', marginTop: 6 }}>
              <button
                type="button"
                className="mono"
                onClick={() => switchMode('forgot')}
                style={{
                  background: 'none',
                  border: 0,
                  padding: 0,
                  color: 'var(--ink-faint)',
                  fontSize: 11,
                  letterSpacing: '0.12em',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                }}
              >
                FORGOT PASSWORD?
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mono"
              style={{ fontSize: 12, color: 'var(--pink, #ff5fa2)', marginTop: 8 }}
            >
              &gt; {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mono"
              style={{ fontSize: 12, color: 'var(--cyan, #5ff5ff)', marginTop: 8 }}
            >
              &gt; {notice}
            </div>
          )}

          <button
            className="btn lg"
            type="submit"
            disabled={pending}
            style={{ width: '100%', marginTop: 8 }}
          >
            {submitLabel}
          </button>
        </form>

        {mode === 'forgot' ? (
          <button
            type="button"
            className="btn ghost"
            style={{ width: '100%', marginTop: 10 }}
            onClick={() => switchMode('in')}
          >
            BACK TO SIGN IN
          </button>
        ) : (
          <button
            type="button"
            className="btn ghost"
            style={{ width: '100%', marginTop: 10 }}
            onClick={() => router.push('/')}
          >
            PLAY AS GUEST
          </button>
        )}

        <div className="auth-divider">OR CONTINUE WITH</div>
        <div className="social">
          <button
            className="btn ghost"
            type="button"
            disabled={pending}
            onClick={() => onOAuth('google')}
          >
            ◆ GOOGLE
          </button>
          <button
            className="btn ghost"
            type="button"
            disabled={pending}
            onClick={() => onOAuth('github')}
          >
            ▣ GITHUB
          </button>
        </div>

        <div
          style={{
            marginTop: 18,
            textAlign: 'center',
            fontSize: 11,
            color: 'var(--ink-faint)',
            letterSpacing: '0.1em',
          }}
        >
          BY SIGNING IN YOU ACCEPT THE ARCADE HALL TERMS
        </div>
      </div>
    </div>
  );
}
