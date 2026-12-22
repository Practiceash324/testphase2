import { useEffect, useState, type SyntheticEvent } from 'react';

interface AdminLoginFormProps {
  d1Configured: boolean;
  emailConfigured: boolean;
  initialToken?: string;
}

type Step = 'request' | 'verify';

export default function AdminLoginForm({
  d1Configured,
  emailConfigured,
  initialToken = '',
}: AdminLoginFormProps) {
  const [step, setStep] = useState<Step>(initialToken ? 'verify' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [totpCode, setTotpCode] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialToken) {
      setStep('verify');
      setToken(initialToken);
    }
  }, [initialToken]);

  async function handleRequestLink(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const response = await fetch('/api/auth/request-link/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        setError(data.message ?? 'Unable to send a sign-in link right now.');
      } else {
        setNotice(
          data.message ??
            'If an active or invited admin account matches that email, a one-time sign-in link has been sent.',
        );
      }
    } catch {
      setError('Network error while requesting your sign-in link.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyToken(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const payload: { token: string; totpCode?: string } = {
        token: token.trim(),
      };
      if (totpCode.trim()) {
        payload.totpCode = totpCode.trim();
      }

      const response = await fetch('/api/auth/verify/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        totpRequired?: boolean;
      };

      if (!response.ok) {
        if (data.totpRequired) {
          setTotpRequired(true);
        }
        setError(data.message ?? 'This sign-in link could not be verified.');
      } else {
        setNotice('Signed in. Redirecting to the admin dashboard...');
        window.location.href = '/admin/';
      }
    } catch {
      setError('Network error while verifying your sign-in link.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-[var(--shadow-sm)]">
        <div className="mb-6 flex items-center justify-between border-b border-[var(--color-border)] pb-4">
          <div>
            <p className="font-[var(--font-mono)] text-xs uppercase tracking-[0.08em] text-[var(--color-text-subtle)]">
              Protected Workspace
            </p>
            <h1 className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-text)]">
              Admin Sign In
            </h1>
          </div>
          <span className="font-[var(--font-mono)] text-xs text-[var(--color-text-subtle)]">
            Passwordless
          </span>
        </div>

        {!d1Configured && (
          <div className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-notice-bg)] p-4 text-sm text-[var(--color-text-muted)]">
            <p className="font-semibold text-[var(--color-text)]">Database binding pending</p>
            <p className="mt-1 leading-relaxed">
              Sign-in requires Cloudflare D1 (<code className="font-[var(--font-mono)] text-xs">DB</code>) to verify accounts and store server-side sessions. Bind D1 in <code className="font-[var(--font-mono)] text-xs">wrangler.jsonc</code> and run migrations first.
            </p>
          </div>
        )}

        {d1Configured && !emailConfigured && (
          <div className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-notice-bg)] p-4 text-sm text-[var(--color-text-muted)]">
            <p className="font-semibold text-[var(--color-text)]">Email delivery not yet configured</p>
            <p className="mt-1 leading-relaxed">
              Configure <code className="font-[var(--font-mono)] text-xs">RESEND_API_KEY</code> and <code className="font-[var(--font-mono)] text-xs">EMAIL_FROM_ADDRESS</code> in Cloudflare Worker secrets to receive one-time sign-in links by email.
            </p>
          </div>
        )}

        <div className="mb-6 flex border-b border-[var(--color-border)] text-sm">
          <button
            type="button"
            onClick={() => {
              setStep('request');
              setError(null);
            }}
            className={`-mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer ${
              step === 'request'
                ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                : 'border-transparent text-[var(--color-text-subtle)] hover:text-[var(--color-text)]'
            }`}
          >
            Request Link
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('verify');
              setError(null);
            }}
            className={`-mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer ${
              step === 'verify'
                ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                : 'border-transparent text-[var(--color-text-subtle)] hover:text-[var(--color-text)]'
            }`}
          >
            Verify Token
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[var(--radius-md)] border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-4 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-accent-soft)] px-3.5 py-2.5 text-sm text-[var(--color-text)]"
          >
            {notice}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestLink} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
              >
                Admin email address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                disabled={loading || !d1Configured}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-accent)] focus:outline-none disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-text-subtle)]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !d1Configured}
              className="w-full rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--color-accent-contrast)] transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
            >
              {loading ? 'Sending link...' : 'Send one-time sign-in link'}
            </button>

            <p className="text-xs leading-relaxed text-[var(--color-text-subtle)]">
              Links expire in 15 minutes and can only be used once. Passwordless sign-in keeps authentication fast on Cloudflare Workers Free.
            </p>
          </form>
        ) : (
          <form onSubmit={handleVerifyToken} className="space-y-4">
            <div>
              <label
                htmlFor="auth-token"
                className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
              >
                One-time token
              </label>
              <input
                id="auth-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste token from your sign-in link"
                disabled={loading || !d1Configured}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5 font-[var(--font-mono)] text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-accent)] focus:outline-none disabled:bg-[var(--color-surface-subtle)]"
              />
            </div>

            <div>
              <label
                htmlFor="totp-code"
                className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
              >
                Authenticator code {totpRequired ? '(required)' : '(if 2FA is enabled)'}
              </label>
              <input
                id="totp-code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required={totpRequired}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                disabled={loading || !d1Configured}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5 font-[var(--font-mono)] text-sm tracking-[0.2em] text-[var(--color-text)] placeholder:tracking-normal placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-accent)] focus:outline-none disabled:bg-[var(--color-surface-subtle)]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !d1Configured}
              className="w-full rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--color-accent-contrast)] transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
            >
              {loading ? 'Verifying...' : 'Verify and enter dashboard'}
            </button>
          </form>
        )}
      </div>

      <p className="mt-5 text-center text-xs text-[var(--color-text-subtle)]">
        <a href="/" className="underline underline-offset-4 hover:text-[var(--color-text)]">
          Return to public website
        </a>
        <span className="mx-2">·</span>
        <span>Protected with HttpOnly sessions &amp; RBAC</span>
      </p>
    </div>
  );
}
