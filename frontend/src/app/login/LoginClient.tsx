'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { Lock, Mail, Building2, User, Shield, Loader2, ShieldCheck, KeyRound, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import BrandMark from '@/components/BrandMark';
import PasswordInput from '@/components/PasswordInput';
import OtpInput from '@/components/OtpInput';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/api-error';

interface ApiError {
  message?: string;
  request?: unknown;
  response?: {
    data?: {
      message?: string | string[];
    };
    status?: number;
  };
}

// Delegates to the shared helper so this page shows the same friendly, filtered
// messages as everywhere else -- never a raw framework diagnostic such as
// "Cannot POST /api/...". The helper already handles the no-response case
// (network failure, CORS, timeout) with its own message.
const errorMessageFrom = (err: unknown, fallback: string) =>
  getApiErrorMessage(err, fallback);

/** Masks an email for display during OTP verification, e.g. "j***@gmail.com". */
const maskEmail = (email: string) => {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 1);
  return `${visible}${'*'.repeat(Math.max(local.length - 1, 3))}@${domain}`;
};

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * The validated `next` redirect target from the URL (e.g. a visitor arriving
 * from the marketing site's "Select plan" button at `?next=/settings/plan`).
 * Only internal same-origin paths are returned, so the parameter can't be used
 * as an open redirect. Read from the live URL rather than state so it survives
 * the signup -> OTP -> login steps on this page.
 */
const safeNextParam = (): string | null => {
  if (typeof window === 'undefined') return null;
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  return null;
};

/**
 * `initialRegister` comes from the server wrapper, which reads `?register=1`
 * from the URL. It used to be picked up in an effect after mount, which meant
 * the first paint -- and anything that only reads the server-rendered HTML,
 * such as a crawler -- saw the sign-in view and its "Welcome back" heading on a
 * sign-up link. Seeding the state instead renders the right view immediately,
 * with no flash and no hydration mismatch.
 */
export default function LoginClient({ initialRegister = false }: { initialRegister?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [role, setRole] = useState<'admin' | 'client'>('admin');
  const [isRegister, setIsRegister] = useState(initialRegister);
  const [error, setError] = useState('');
  // A one-time flash shown after a forced logout (e.g. the account signed in
  // on another device), read from sessionStorage on mount — see the effect
  // below and lib/api.ts.
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  // Post-signup OTP verification step. `pendingEmail` set means the signup
  // request succeeded and we're now waiting on the 6-digit code.
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Login two-step verification. `twoFactorEmail` is set when a correct
  // password returns `two_factor_required`: the account has 2FA on, so a code
  // was emailed and we collect it here before any token is issued. The typed
  // `password` is kept in state so "Resend code" can re-issue by calling login
  // again.
  const [twoFactorEmail, setTwoFactorEmail] = useState('');
  const [twoFactorTarget, setTwoFactorTarget] = useState('');
  const [twoFactorOtp, setTwoFactorOtp] = useState('');
  const [twoFactorError, setTwoFactorError] = useState('');
  const [twoFactorVerifying, setTwoFactorVerifying] = useState(false);
  const [twoFactorResendCooldown, setTwoFactorResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (twoFactorResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setTwoFactorResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [twoFactorResendCooldown]);

  useEffect(() => {
    // Surface (once) the reason a forced logout sent the user back here, then
    // clear it so it doesn't reappear on a later manual visit to /login.
    try {
      const reason = sessionStorage.getItem('auth_logout_reason');
      if (reason) {
        setNotice(reason);
        sessionStorage.removeItem('auth_logout_reason');
      }
    } catch {
      // sessionStorage unavailable; no flash to show.
    }
  }, []);

  // Forgot-password flow (admin only). Kept as its own small state machine,
  // separate from the signup-OTP state above, since the two flows are never
  // active at the same time but do share the OtpInput/resend-cooldown UX.
  type ForgotStep = 'email' | 'otp' | 'reset' | null;
  const [forgotStep, setForgotStep] = useState<ForgotStep>(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotInfo, setForgotInfo] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResendCooldown, setForgotResendCooldown] = useState(0);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    if (forgotResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setForgotResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [forgotResendCooldown]);

  const resetForgotPasswordState = () => {
    setForgotStep(null);
    setForgotEmail('');
    setForgotError('');
    setForgotInfo('');
    setForgotOtp('');
    setForgotResendCooldown(0);
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const openForgotPassword = () => {
    setError('');
    setForgotEmail(email);
    setForgotStep('email');
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotSubmitting) return;
    setForgotError('');
    setForgotSubmitting(true);

    try {
      const res = await api.post('auth/forgot-password', { email: forgotEmail.trim() });
      setForgotInfo(
        res.data?.message ||
          'If an account exists for this email, a verification code has been sent.',
      );
      setForgotOtp('');
      setForgotResendCooldown(RESEND_COOLDOWN_SECONDS);
      setForgotStep('otp');
    } catch (err: unknown) {
      setForgotError(errorMessageFrom(err, 'Something went wrong. Please try again.'));
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotSubmitting || forgotOtp.length !== 6) return;
    setForgotError('');
    setForgotSubmitting(true);

    try {
      const res = await api.post('auth/verify-reset-otp', {
        email: forgotEmail.trim(),
        code: forgotOtp,
      });
      setResetToken(res.data.resetToken);
      setForgotStep('reset');
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      setForgotError(
        errorMessageFrom(
          err,
          status === 429 ? 'Too many attempts. Please try again later.' : 'Invalid verification code.',
        ),
      );
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleResendResetOtp = async () => {
    if (forgotSubmitting || forgotResendCooldown > 0) return;
    setForgotError('');
    setForgotSubmitting(true);

    try {
      await api.post('auth/forgot-password', { email: forgotEmail.trim() });
      setForgotOtp('');
      setForgotResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success('A new verification code has been sent.');
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      if (status === 429) {
        setForgotError(errorMessageFrom(err, 'Please wait before requesting another code.'));
      } else {
        toast.error(errorMessageFrom(err, 'Could not resend the code. Please try again.'));
      }
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotSubmitting) return;
    setForgotError('');

    if (newPassword.length < 8) {
      setForgotError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setForgotError('Passwords do not match.');
      return;
    }

    setForgotSubmitting(true);
    try {
      await api.post('auth/reset-password', {
        resetToken,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      toast.success('Password reset successfully. Please log in with your new password.');
      resetForgotPasswordState();
      setPassword('');
    } catch (err: unknown) {
      setForgotError(
        errorMessageFrom(err, 'Could not reset your password. Please start the process again.'),
      );
    } finally {
      setForgotSubmitting(false);
    }
  };

  const completeAdminLogin = async (
    accessToken: string,
    refreshToken: string | undefined,
    fallbackName: string,
    fallbackTenantName?: string,
  ) => {
    localStorage.setItem('token', accessToken);
    if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
    const me = await api.get('users/me');
    login(
      accessToken,
      {
        ...me.data,
        name: me.data.name || fallbackName,
        tenantName: me.data.tenantName || fallbackTenantName,
      },
      // Honor a ?next=/path landing target (e.g. a visitor sent from the
      // marketing site's "Select plan" button to the pricing page). Read at
      // call time so it survives the signup -> OTP -> login hop on this page.
      safeNextParam(),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      if (role === 'admin') {
        if (isRegister) {
          localStorage.removeItem('client_token');
          localStorage.removeItem('client_refresh_token');
          localStorage.removeItem('guard_token');
          await api.post('auth/register', {
            name: name || 'Admin',
            email,
            password,
            tenantName,
          });
          setPendingEmail(email);
          setResendCooldown(RESEND_COOLDOWN_SECONDS);
        } else {
          localStorage.removeItem('client_token');
          localStorage.removeItem('client_refresh_token');
          localStorage.removeItem('guard_token');
          const res = await api.post('auth/login', { email, password });
          if (res.data?.status === 'two_factor_required') {
            // Password was correct but 2FA is on: collect the emailed code
            // before any token exists. No session is created until verify.
            setTwoFactorEmail(res.data.email || email);
            setTwoFactorTarget(res.data.target || '');
            setTwoFactorOtp('');
            setTwoFactorError('');
            setTwoFactorResendCooldown(RESEND_COOLDOWN_SECONDS);
          } else {
            await completeAdminLogin(res.data.access_token, res.data.refresh_token, 'Admin User');
          }
        }
      } else {
        // Client flow -- sign-in only. Client accounts are created by the
        // agency that serves them (Clients -> Create portal user), because
        // nothing typed on this page identifies which agency a client is with.
        localStorage.removeItem('token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        localStorage.removeItem('guard_token');
        const res = await api.post('client-auth/login', { email, password });
        localStorage.setItem('client_token', res.data.access_token);
        if (res.data.refresh_token) localStorage.setItem('client_refresh_token', res.data.refresh_token);
        // First sign-in on an agency-issued temporary password: force the
        // client to set their own before the portal (same page the dedicated
        // /client/login uses).
        router.push(res.data.mustChangePassword ? '/client/change-password' : '/client/dashboard');
      }
    } catch (err: unknown) {
      setError(errorMessageFrom(err, 'Authentication failed'));
    } finally {
      setLoading(false);
    }
  };

  // Only the admin signup issues an OTP: the client portal has no signup to
  // verify, so `pendingEmail` is never set from the client tab.
  const verifyEndpoint = 'auth/verify-email';
  const resendEndpoint = 'auth/resend-otp';

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || otp.length !== 6) return;
    setOtpError('');
    setVerifying(true);

    try {
      const res = await api.post(verifyEndpoint, { email: pendingEmail, code: otp });

      toast.success('Email verified successfully.');

      await completeAdminLogin(res.data.access_token, res.data.refresh_token, name || 'Admin', tenantName);
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      setOtpError(
        errorMessageFrom(
          err,
          status === 429 ? 'Too many attempts. Please try again later.' : 'Invalid verification code.',
        ),
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending || resendCooldown > 0) return;
    setOtpError('');
    setResending(true);

    try {
      await api.post(resendEndpoint, { email: pendingEmail });
      setOtp('');
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success('A new verification code has been sent.');
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      if (status === 429) {
        setOtpError(errorMessageFrom(err, 'Please wait before requesting another code.'));
      } else {
        toast.error(errorMessageFrom(err, 'Could not resend the code. Please try again.'));
      }
    } finally {
      setResending(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (twoFactorVerifying || twoFactorOtp.length !== 6) return;
    setTwoFactorError('');
    setTwoFactorVerifying(true);

    try {
      const res = await api.post('auth/login/verify-2fa', {
        email: twoFactorEmail,
        code: twoFactorOtp,
      });
      await completeAdminLogin(res.data.access_token, res.data.refresh_token, 'Admin User');
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      setTwoFactorError(
        errorMessageFrom(
          err,
          status === 429 ? 'Too many attempts. Please try again later.' : 'Invalid verification code.',
        ),
      );
    } finally {
      setTwoFactorVerifying(false);
    }
  };

  const handleResendTwoFactor = async () => {
    if (twoFactorVerifying || twoFactorResendCooldown > 0) return;
    setTwoFactorError('');
    // Re-running login re-issues the code (the password is still in state).
    try {
      await api.post('auth/login', { email: twoFactorEmail, password });
      setTwoFactorOtp('');
      setTwoFactorResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success('A new sign-in code has been sent.');
    } catch (err: unknown) {
      const status = (err as ApiError).response?.status;
      if (status === 429) {
        setTwoFactorError(errorMessageFrom(err, 'Please wait before requesting another code.'));
      } else {
        toast.error(errorMessageFrom(err, 'Could not resend the code. Please try again.'));
      }
    }
  };

  const cancelTwoFactor = () => {
    setTwoFactorEmail('');
    setTwoFactorTarget('');
    setTwoFactorOtp('');
    setTwoFactorError('');
    setTwoFactorResendCooldown(0);
    setPassword('');
  };

  const inputClass =
    'w-full rounded-[var(--radius)] border border-border bg-card py-3 pl-11 pr-4 text-base sm:text-sm text-foreground outline-none transition hover:border-primary/30 focus:border-primary/40 focus:ring-2 focus:ring-ring/50';
  // One treatment for every primary submit on this page (Sign In, the OTP and
  // reset steps), so they all share the same hover lift and press feedback.
  const primaryButtonClass =
    'flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius)] bg-primary px-4 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:bg-primary/90 hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 motion-reduce:active:scale-100';
  const iconClass =
    'pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 pb-28 pt-10 sm:pb-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <BrandMark variant="lockup" lockupWidth={260} className="w-[220px] sm:w-[260px]" />
        </div>

        {forgotStep === 'email' ? (
          <div className="surface-card p-5 shadow-md sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <KeyRound size={24} />
              </div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">Forgot password</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter your registered email address and we&apos;ll send you a verification code.
              </p>
            </div>

            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="recovery-email" className="text-eyebrow">Email Address</label>
                <div className="relative">
                  <Mail className={iconClass} size={17} />
                  <input
                    id="recovery-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    className={inputClass}
                    placeholder="name@company.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
              </div>

              {forgotError && (
                <p className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-xs font-semibold text-error" role="alert">
                  {forgotError}
                </p>
              )}

              <button
                type="submit"
                disabled={forgotSubmitting}
                className={primaryButtonClass}
              >
                {forgotSubmitting && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
                Send OTP
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={resetForgotPasswordState}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
              >
                <ArrowLeft size={14} />
                Back to login
              </button>
            </div>
          </div>
        ) : forgotStep === 'otp' ? (
          <div className="surface-card p-5 shadow-md sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck size={24} />
              </div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">Verify your email</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {forgotInfo || 'If an account exists for this email, a verification code has been sent to'}
                <br />
                <span className="font-semibold text-foreground">{maskEmail(forgotEmail)}</span>
              </p>
            </div>

            <form onSubmit={handleVerifyResetOtp} className="space-y-5">
              <OtpInput value={forgotOtp} onChange={setForgotOtp} disabled={forgotSubmitting} autoFocus />

              {forgotError && (
                <p
                  className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-center text-xs font-semibold text-error"
                  role="alert"
                >
                  {forgotError}
                </p>
              )}

              <button
                type="submit"
                disabled={forgotSubmitting || forgotOtp.length !== 6}
                className={primaryButtonClass}
              >
                {forgotSubmitting && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
                Verify OTP
              </button>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-muted-foreground">Didn&apos;t receive the code? </span>
              <button
                type="button"
                onClick={handleResendResetOtp}
                disabled={forgotSubmitting || forgotResendCooldown > 0}
                className="font-semibold text-primary transition hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              >
                {forgotResendCooldown > 0 ? `Resend code in ${forgotResendCooldown}s` : 'Resend code'}
              </button>
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={resetForgotPasswordState}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
              >
                <ArrowLeft size={14} />
                Back
              </button>
            </div>
          </div>
        ) : forgotStep === 'reset' ? (
          <div className="surface-card p-5 shadow-md sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Lock size={24} />
              </div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">Create new password</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose a new password for your account.
              </p>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reset-password" className="text-eyebrow">New Password</label>
                <PasswordInput
                  icon={Lock}
                  iconClassName={iconClass}
                  className={inputClass}
                  placeholder="••••••••"
                  id="reset-password"
                  value={newPassword}
                  showRequirements
                  onChange={setNewPassword}
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-confirm-password" className="text-eyebrow">Confirm New Password</label>
                <PasswordInput
                  icon={Lock}
                  iconClassName={iconClass}
                  className={inputClass}
                  placeholder="••••••••"
                  id="reset-confirm-password"
                  value={confirmNewPassword}
                  compareWith={newPassword}
                  onChange={setConfirmNewPassword}
                  autoComplete="new-password"
                  required
                />
              </div>

              {forgotError && (
                <p className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-xs font-semibold text-error" role="alert">
                  {forgotError}
                </p>
              )}

              <button
                type="submit"
                disabled={forgotSubmitting}
                className={`mt-2 ${primaryButtonClass}`}
              >
                {forgotSubmitting && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
                Reset Password
              </button>
            </form>
          </div>
        ) : twoFactorEmail ? (
          <div className="surface-card p-5 shadow-md sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck size={24} />
              </div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">Two-step verification</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter the 6-digit code we sent to
                <br />
                <span className="font-semibold text-foreground">{twoFactorTarget || maskEmail(twoFactorEmail)}</span>
              </p>
            </div>

            <form onSubmit={handleVerifyTwoFactor} className="space-y-5">
              <OtpInput value={twoFactorOtp} onChange={setTwoFactorOtp} disabled={twoFactorVerifying} autoFocus />

              {twoFactorError && (
                <p
                  className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-center text-xs font-semibold text-error"
                  role="alert"
                >
                  {twoFactorError}
                </p>
              )}

              <button
                type="submit"
                disabled={twoFactorVerifying || twoFactorOtp.length !== 6}
                className={primaryButtonClass}
              >
                {twoFactorVerifying && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
                Verify &amp; sign in
              </button>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-muted-foreground">Didn&apos;t receive the code? </span>
              <button
                type="button"
                onClick={handleResendTwoFactor}
                disabled={twoFactorVerifying || twoFactorResendCooldown > 0}
                className="font-semibold text-primary transition hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              >
                {twoFactorResendCooldown > 0 ? `Resend code in ${twoFactorResendCooldown}s` : 'Resend code'}
              </button>
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={cancelTwoFactor}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
              >
                <ArrowLeft size={14} />
                Back to login
              </button>
            </div>
          </div>
        ) : pendingEmail ? (
          <div className="surface-card p-5 shadow-md sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck size={24} />
              </div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">Verify your email</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                We&apos;ve sent a 6-digit verification code to
                <br />
                <span className="font-semibold text-foreground">{maskEmail(pendingEmail)}</span>
              </p>
            </div>

            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <OtpInput value={otp} onChange={setOtp} disabled={verifying} autoFocus />

              {otpError && (
                <p
                  className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-center text-xs font-semibold text-error"
                  role="alert"
                >
                  {otpError}
                </p>
              )}

              <button
                type="submit"
                disabled={verifying || otp.length !== 6}
                className={primaryButtonClass}
              >
                {verifying && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
                Verify Email
              </button>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-muted-foreground">Didn&apos;t receive the code? </span>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resending || resendCooldown > 0}
                className="font-semibold text-primary transition hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              >
                {resending
                  ? 'Sending…'
                  : resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : 'Resend code'}
              </button>
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setPendingEmail('');
                  setOtp('');
                  setOtpError('');
                }}
                className="text-xs font-semibold text-muted-foreground transition hover:text-foreground"
              >
                Use a different email
              </button>
            </div>
          </div>
        ) : (
        <div className="surface-card p-5 shadow-md sm:p-8">
          {/* Role Switcher */}
          <div className="mb-7 flex gap-1 rounded-[var(--radius)] border border-border bg-muted p-1">
            <button
              type="button"
              aria-pressed={role === 'admin'}
              onClick={() => { setRole('admin'); setError(''); }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--radius-sm)] py-2.5 text-xs font-bold uppercase tracking-wide transition ${role === 'admin' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Shield size={14} />
              Admin
            </button>
            <button
              type="button"
              aria-pressed={role === 'client'}
              onClick={() => { setRole('client'); setIsRegister(false); setError(''); }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--radius-sm)] py-2.5 text-xs font-bold uppercase tracking-wide transition ${role === 'client' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <User size={14} />
              Client
            </button>
          </div>

          {/*
            h1, not h2: this is the page's main heading in both views, and the
            route had no h1 at all. Styling is unchanged -- the same classes are
            carried over, so it renders exactly as before.
          */}
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">
            {isRegister ? 'Create your AegisLead account' : 'Welcome back'}
          </h1>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">
            {isRegister
              ? 'Signing up as a company administrator'
              : `Sign in to your ${role === 'admin' ? 'admin' : 'client'} dashboard`}
          </p>

          {notice && !isRegister && (
            <p
              className="mb-4 rounded-[var(--radius-sm)] border border-warning/30 bg-warning-wash p-3 text-xs font-semibold text-warning"
              role="status"
            >
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="signup-name" className="text-eyebrow">Full Name</label>
                <div className="relative">
                  <User className={iconClass} size={17} />
                  <input id="signup-name" type="text" autoComplete="name" className={inputClass} placeholder="John Doe" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
              </div>
            )}

            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="signup-company" className="text-eyebrow">Company Name</label>
                <div className="relative">
                  <Building2 className={iconClass} size={17} />
                  <input id="signup-company" type="text" autoComplete="organization" className={inputClass} placeholder="Acme Security" value={tenantName} onChange={(e) => setTenantName(e.target.value)} required />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-eyebrow">Email Address</label>
              <div className="relative">
                <Mail className={iconClass} size={17} />
                <input id="login-email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} className={inputClass} placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-eyebrow">Password</label>
                {!isRegister && role === 'admin' && (
                  <button
                    type="button"
                    onClick={openForgotPassword}
                    className="text-xs font-semibold text-primary transition hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <PasswordInput
                icon={Lock}
                iconClassName={iconClass}
                className={inputClass}
                placeholder="••••••••"
                id="login-password"
                value={password}
                showRequirements={isRegister}
                onChange={setPassword}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
              />
            </div>

            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="signup-confirm-password" className="text-eyebrow">Confirm Password</label>
                <PasswordInput
                  icon={Lock}
                  iconClassName={iconClass}
                  className={inputClass}
                  placeholder="••••••••"
                  id="signup-confirm-password"
                  value={confirmPassword}
                  compareWith={password}
                  onChange={setConfirmPassword}
                  autoComplete="new-password"
                  required
                />
              </div>
            )}

            {error && (
              <p className="rounded-[var(--radius-sm)] border border-error/20 bg-error-wash p-3 text-xs font-semibold text-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`mt-2 ${primaryButtonClass}`}
            >
              {loading && <Loader2 className="animate-spin motion-reduce:animate-none" size={18} />}
              {loading ? (isRegister ? 'Creating account...' : 'Signing in...') : isRegister ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          {/*
            Signing up creates an agency workspace, which only an administrator
            does. A client's account is created for them by the agency they
            already work with, so the client tab says who to ask instead of
            offering a form that could not know which agency to join.
          */}
          <div className="mt-6 text-center">
            {role === 'admin' ? (
              <button
                type="button"
                onClick={() => setIsRegister(!isRegister)}
                className="text-sm font-semibold text-muted-foreground transition hover:text-primary"
              >
                {isRegister ? 'Already have an account? Sign in' : "Don't have an account? Register"}
              </button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Need access? Your security provider creates your portal account —
                ask your account manager for an invitation.
              </p>
            )}
          </div>
        </div>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Are you a security officer?{' '}
          <a href="/guard/login" className="font-semibold text-primary hover:underline">
            Guard sign in
          </a>
        </p>
      </div>
    </div>
  );
}
