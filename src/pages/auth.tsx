import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import type { AuthError } from '@supabase/supabase-js';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { mascotUrl } from '@/lib/mascots';
import { supabase } from '@/lib/supabase';
import logoDark from '@/assets/brand/logo-dark.png';
import logoLight from '@/assets/brand/logo-full.png';
import bgDark from '@/assets/backgrounds/bg-dark.webp';
import bgLight from '@/assets/backgrounds/bg-light.webp';

/**
 * Auth — sign in / create account (docs/design/pages/auth.md).
 *
 * One card, two state-driven modes (the router lands with the real pages
 * milestone). Registration is enforced server-side by the founder-allowlist
 * trigger; every auth failure maps to friendly copy — never raw error text.
 * Client validation runs before any network call.
 */

type Mode = 'signin' | 'register';

const SIGN_UP_FALLBACK = 'Registration is limited to the two company founders.';
const CONFIRMATION_NOTICE = 'Account created — check your inbox to confirm, then sign in.';
const NETWORK_ERROR_COPY = 'Unable to reach the server. Check your internet connection and try again.';

const authSchema = z
  .object({
    // Mode rides in the form values so validation rules stay deterministic.
    mode: z.enum(['signin', 'register']),
    fullName: z.string().trim(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Email is required.')
      .email('Enter a valid email address.'),
    password: z.string().min(1, 'Password is required.'),
  })
  .superRefine((values, ctx) => {
    if (values.mode === 'register') {
      if (values.fullName.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fullName'],
          message: 'Please enter your full name.',
        });
      }
      if (values.password.length < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['password'],
          message: 'Password must be at least 8 characters.',
        });
      }
    }
  });

type AuthFormValues = z.infer<typeof authSchema>;

/** Friendly copy for sign-in failures — never raw error text (auth.md §2). */
function describeSignInError(error: AuthError): { message: string; needsConfirmation?: boolean } {
  const code = error.code ?? '';
  const raw = error.message ?? '';
  if (/failed to fetch|network|load failed|fetch failed/i.test(raw)) {
    return { message: NETWORK_ERROR_COPY };
  }
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(raw)) {
    return {
      message:
        'Wrong email or password. Double-check capitalization and spaces, or tap "Forgot password?" below.',
    };
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(raw)) {
    return {
      message: 'Please confirm your email first — check your inbox (and spam folder).',
      needsConfirmation: true,
    };
  }
  if (
    code === 'over_request_rate_limit' ||
    error.status === 429 ||
    /rate limit|too many requests/i.test(raw)
  ) {
    return { message: 'Too many sign-in attempts — wait a minute and try again.' };
  }
  return { message: 'Something went wrong — try again.' };
}

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverNotice, setServerNotice] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  const form = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
    mode: 'onTouched',
    defaultValues: { mode: 'signin', fullName: '', email: '', password: '' },
  });

  const { isSubmitting, errors } = form.formState;
  const nameError = errors.fullName?.message;
  const emailError = errors.email?.message;
  const passwordError = errors.password?.message;

  function switchMode(next: Mode): void {
    if (next === mode) return;
    setMode(next);
    setShowPassword(false);
    setAwaitingConfirmation(false);
    setServerError(null);
    setServerNotice(null);
    setNeedsEmailConfirm(false);
    form.setValue('mode', next);
    form.setValue('password', '');
    form.clearErrors(); // fresh validation state; typed values (email, name) stay
  }

  async function handleForgotPassword(): Promise<void> {
    setServerError(null);
    setServerNotice(null);
    const normalizedEmail = form.getValues('email').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setServerError('Enter your founder email above first, then tap "Forgot password?".');
      return;
    }

    setIsResettingPassword(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/settings`,
      });
      if (error) {
        console.error('[auth] resetPassword error:', { code: error.code, status: error.status });
        setServerError('Could not send reset link right now. Please try again in a minute.');
      } else {
        setServerNotice(`Password reset link sent to ${normalizedEmail}. Check your inbox.`);
      }
    } catch {
      setServerError(NETWORK_ERROR_COPY);
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function handleResendConfirmation(): Promise<void> {
    const normalizedEmail = form.getValues('email').trim().toLowerCase();
    if (!normalizedEmail) return;
    setServerError(null);
    setServerNotice(null);
    setIsResettingPassword(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: normalizedEmail,
      });
      if (error) {
        setServerError('Could not resend confirmation email right now. Try again shortly.');
      } else {
        setServerNotice(`Confirmation email resent to ${normalizedEmail}.`);
        setNeedsEmailConfirm(false);
      }
    } catch {
      setServerError(NETWORK_ERROR_COPY);
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function onSubmit(values: AuthFormValues): Promise<void> {
    setServerError(null);
    setServerNotice(null);
    setNeedsEmailConfirm(false);

    const normalizedEmail = values.email.trim().toLowerCase();

    if (values.mode === 'signin') {
      try {
        let { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: values.password,
        });

        // Mobile retry: if invalid credentials and password had accidental leading/trailing spaces
        if (
          error &&
          (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message))
        ) {
          const trimmedPassword = values.password.trim();
          if (trimmedPassword !== values.password) {
            const retryRes = await supabase.auth.signInWithPassword({
              email: normalizedEmail,
              password: trimmedPassword,
            });
            if (!retryRes.error) {
              return;
            }
            error = retryRes.error;
          }
        }

        if (error) {
          console.error('[auth] signIn rejected:', {
            code: error.code ?? 'unknown',
            status: error.status ?? 'unknown',
          });
          const described = describeSignInError(error);
          setServerError(described.message);
          setNeedsEmailConfirm(Boolean(described.needsConfirmation));
          return;
        }
        // Success → the SessionProvider listener flips App to the app view.
        return;
      } catch (cause: unknown) {
        console.error(
          '[auth] signIn network error:',
          cause instanceof Error ? cause.message : 'unknown',
        );
        setServerError(NETWORK_ERROR_COPY);
        return;
      }
    }

    // The allowlist trigger upserts profiles.full_name from this metadata.
    try {
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: values.password,
        options: { data: { full_name: values.fullName } },
      });

      if (error) {
        if (/failed to fetch|network|load failed|fetch failed/i.test(error.message)) {
          setServerError(NETWORK_ERROR_COPY);
          return;
        }
        // Any non-network signUp failure maps to the same copy — the allowlist rejection
        // surfaces as a database/500 error, and we must never reveal whether an
        // email is allowlisted. Diagnostics stay in the console (no secrets).
        console.error('[auth] signUp rejected:', {
          code: error.code ?? 'unknown',
          status: error.status ?? 'unknown',
          message: error.message,
        });
        setServerError(SIGN_UP_FALLBACK);
        return;
      }

      // Supabase GoTrue returns empty identities if user already exists
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        switchMode('signin');
        setServerNotice(
          'This founder account is already registered. Please sign in with your password below.',
        );
        return;
      }

      if (data.session) {
        // Email confirmation disabled → session is live; listener flips the view.
        return;
      }
      setAwaitingConfirmation(true);
    } catch (cause: unknown) {
      console.error(
        '[auth] signUp network error:',
        cause instanceof Error ? cause.message : 'unknown',
      );
      setServerError(NETWORK_ERROR_COPY);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      {/* Backdrop — theme-swapped, covered, slightly dimmed so the card pops */}
      <div aria-hidden="true" className="absolute inset-0">
        <img src={bgLight} alt="" className="h-full w-full object-cover dark:hidden" />
        <img src={bgDark} alt="" className="hidden h-full w-full object-cover dark:block" />
        <div className="absolute inset-0 bg-black/10 dark:bg-black/40" />
      </div>

      {/* Card + decorative mascot anchored to its top-right corner */}
      <div className="relative w-full max-w-[420px]">
        <img
          src={mascotUrl('rohit', '01-wave')}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 -top-12 z-10 h-24 w-24 select-none sm:-right-6 sm:h-28 sm:w-28"
        />

        <Card className="relative shadow-float">
          {/* Brand lockup — CSS theme swap (logo-full on light, logo-dark on dark) */}
          <img src={logoLight} alt="Taskmaster" className="h-8 w-auto dark:hidden sm:h-9" />
          <img src={logoDark} alt="Taskmaster" className="hidden h-8 w-auto dark:block sm:h-9" />
          <p className="mt-1.5 text-meta text-faint">Founder Operations Hub</p>

          {awaitingConfirmation ? (
            /* Success without session (email confirmation enabled) */
            <div className="mt-6">
              <h1 className="sr-only">Check your inbox</h1>
              <div role="status" className="flex flex-col items-center gap-4 text-center">
                <IconTile tint="green" size="md" className="h-12 w-12">
                  <MailCheck className="h-6 w-6" aria-hidden="true" />
                </IconTile>
                <p className="text-body font-semibold text-foreground">{CONFIRMATION_NOTICE}</p>
                <Button variant="secondary" className="w-full" onClick={() => switchMode('signin')}>
                  Back to sign in
                </Button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="mt-5 text-h1 text-foreground">
                {mode === 'signin' ? 'Sign in' : 'Create account'}
              </h1>

              <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="mt-4">
                <input type="hidden" {...form.register('mode')} />

                <div className="space-y-4">
                  {mode === 'register' && (
                    <div className="space-y-1.5">
                      <label htmlFor="auth-full-name" className="text-[13px] font-semibold">
                        Full name
                      </label>
                      <Input
                        id="auth-full-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your name"
                        disabled={isSubmitting}
                        aria-invalid={nameError !== undefined}
                        aria-describedby={nameError !== undefined ? 'auth-full-name-error' : undefined}
                        {...form.register('fullName')}
                      />
                      {nameError && (
                        <p id="auth-full-name-error" className="text-caption text-pill-danger-text">
                          {nameError}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor="auth-email" className="text-[13px] font-semibold">
                      Email
                    </label>
                    <Input
                      id="auth-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="you@company.com"
                      disabled={isSubmitting}
                      aria-invalid={emailError !== undefined}
                      aria-describedby={emailError !== undefined ? 'auth-email-error' : undefined}
                      {...form.register('email')}
                    />
                    {emailError && (
                      <p id="auth-email-error" className="text-caption text-pill-danger-text">
                        {emailError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-password" className="text-[13px] font-semibold">
                      Password
                    </label>
                    <div className="relative">
                      <Input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                        disabled={isSubmitting}
                        aria-invalid={passwordError !== undefined}
                        aria-describedby={
                          passwordError !== undefined ? 'auth-password-error' : undefined
                        }
                        className="pr-12"
                        {...form.register('password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        disabled={isSubmitting}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {passwordError && (
                      <p id="auth-password-error" className="text-caption text-pill-danger-text">
                        {passwordError}
                      </p>
                    )}
                  </div>
                </div>

                {serverNotice && (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2 rounded-sm bg-accent px-3 py-2.5"
                  >
                    <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
                    <p className="text-meta font-medium text-accent-foreground">{serverNotice}</p>
                  </div>
                )}

                {serverError && (
                  <div
                    role="alert"
                    className="mt-4 space-y-2 rounded-sm bg-pill-danger px-3 py-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
                      <p className="text-meta font-medium text-pill-danger-text">{serverError}</p>
                    </div>
                    {needsEmailConfirm ? (
                      <button
                        type="button"
                        disabled={isResettingPassword}
                        onClick={() => void handleResendConfirmation()}
                        className="ml-6 inline-flex min-h-[44px] items-center text-caption font-semibold text-pill-danger-text underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {isResettingPassword ? 'Resending…' : 'Resend confirmation email'}
                      </button>
                    ) : null}
                  </div>
                )}

                <Button type="submit" size="lg" className="mt-5 w-full" disabled={isSubmitting}>
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </Button>
              </form>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  className="justify-start px-2"
                  onClick={() => switchMode(mode === 'signin' ? 'register' : 'signin')}
                >
                  {mode === 'signin' ? 'New here? Create an account' : 'Already set up? Sign in'}
                </Button>
                {mode === 'signin' ? (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isResettingPassword || isSubmitting}
                    onClick={() => void handleForgotPassword()}
                    className="px-2 text-muted-foreground"
                  >
                    {isResettingPassword ? 'Sending…' : 'Forgot password?'}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
