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
    email: z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
  })
  .superRefine((values, ctx) => {
    if (values.mode === 'register' && values.fullName.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fullName'],
        message: 'Please enter your full name.',
      });
    }
  });

type AuthFormValues = z.infer<typeof authSchema>;

/** Friendly copy for sign-in failures — never raw error text (auth.md §2). */
function describeSignInError(error: AuthError): string {
  const code = error.code ?? '';
  if (/failed to fetch|network|load failed|fetch failed/i.test(error.message)) {
    return NETWORK_ERROR_COPY;
  }
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) {
    return 'Wrong email or password.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(error.message)) {
    return 'Please confirm your email first — check your inbox.';
  }
  return 'Something went wrong — try again.';
}

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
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
    form.setValue('mode', next);
    form.setValue('password', '');
    form.clearErrors(); // fresh validation state; typed values (email, name) stay
  }

  async function onSubmit(values: AuthFormValues): Promise<void> {
    setServerError(null);

    if (values.mode === 'signin') {
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: values.password,
        });
        if (error) {
          setServerError(describeSignInError(error));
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
        email: values.email,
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
                      autoComplete="email"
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

                {serverError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-sm bg-pill-danger px-3 py-2.5"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
                    <p className="text-meta font-medium text-pill-danger-text">{serverError}</p>
                  </div>
                )}

                <Button type="submit" size="lg" className="mt-5 w-full" disabled={isSubmitting}>
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </Button>
              </form>

              <Button
                variant="ghost"
                className="mt-2 w-full justify-start"
                onClick={() => switchMode(mode === 'signin' ? 'register' : 'signin')}
              >
                {mode === 'signin' ? 'New here? Create an account' : 'Already set up? Sign in'}
              </Button>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
