import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Moon,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';

import { ConfirmDialog, PageHeader, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { ApiKeysManager } from '@/features/settings/components/api-keys-manager';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { normalizeSupabaseError } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  updateOwnPassword,
  updateOwnProfile,
  updatePasswordSchema,
  updateProfileSchema,
  type UpdatePasswordInput,
  type UpdateProfileInput,
} from '@/features/settings/services/settings.service';

/**
 * Founder Profile, Theme, Workspace Info & Password Settings (`/settings` — Epic 3H / ST-01).
 */
export function SettingsPage() {
  const { user, profile, organization, orgMembers, refreshProfile, signOut } = useSession();
  const { dark, toggleTheme } = useTheme();
  const { isInstallable, isInstalled, isIos, install } = usePwaInstall();
  const toast = useToast();

  const [savingProfile, setSavingProfile] = React.useState(false);
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [signOutDialogOpen, setSignOutDialogOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
    },
  });

  React.useEffect(() => {
    profileForm.reset({
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
    });
  }, [profile?.full_name, profile?.phone, profileForm]);

  const passwordForm = useForm<UpdatePasswordInput>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const handleSaveProfile = profileForm.handleSubmit(async (values) => {
    if (!user?.id) return;
    setSavingProfile(true);
    try {
      await updateOwnProfile(user.id, values);
      await refreshProfile();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    } finally {
      setSavingProfile(false);
    }
  });

  const handleSavePassword = passwordForm.handleSubmit(async (values) => {
    setSavingPassword(true);
    try {
      await updateOwnPassword(values);
      passwordForm.reset({ password: '', confirmPassword: '' });
      toast.success('Password updated');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    } finally {
      setSavingPassword(false);
    }
  });

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setSignOutDialogOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Manage your founder profile, appearance, security, and workspace details."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* 1. Founder Profile */}
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile tint="green" size="md">
              <User className="h-5 w-5" aria-hidden="true" />
            </IconTile>
            <div>
              <h2 className="text-h2 text-foreground">Founder profile</h2>
              <p className="text-meta text-muted-foreground">
                Shown in greetings, task assignments, notes, and audit trails.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
            <div>
              <label htmlFor="settings-email" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Account email
              </label>
              <Input
                id="settings-email"
                value={profile?.email ?? user?.email ?? ''}
                disabled
                readOnly
              />
            </div>

            <div>
              <label htmlFor="settings-name" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Full name <span className="text-red-600">*</span>
              </label>
              <Input
                id="settings-name"
                placeholder="e.g. Rohit Bag"
                aria-invalid={Boolean(profileForm.formState.errors.full_name)}
                {...profileForm.register('full_name')}
              />
              {profileForm.formState.errors.full_name ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {profileForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="settings-phone" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Phone number
              </label>
              <Input
                id="settings-phone"
                type="tel"
                placeholder="+91 98765 43210"
                {...profileForm.register('phone')}
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={savingProfile}
                className="min-h-[44px]"
              >
                {savingProfile ? 'Saving…' : 'Save profile'}
              </Button>
            </div>
          </form>
        </Card>

        {/* 2. Appearance + Workspace Info */}
        <div className="space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <IconTile tint="amber" size="md">
                {dark ? (
                  <Moon className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Sun className="h-5 w-5" aria-hidden="true" />
                )}
              </IconTile>
              <div>
                <h2 className="text-h2 text-foreground">Appearance</h2>
                <p className="text-meta text-muted-foreground">
                  Switch between warm off-white light mode and deep forest dark mode.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={!dark}
                onClick={() => {
                  if (dark) toggleTheme();
                }}
                className={cn(
                  'flex min-h-[56px] items-center justify-center gap-2 rounded-sm border px-4 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  !dark
                    ? 'border-green-500 bg-lime-300/40 text-foreground dark:bg-lime-300/20'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                )}
              >
                <Sun className="h-4 w-4" aria-hidden="true" />
                <span>Light</span>
              </button>

              <button
                type="button"
                aria-pressed={dark}
                onClick={() => {
                  if (!dark) toggleTheme();
                }}
                className={cn(
                  'flex min-h-[56px] items-center justify-center gap-2 rounded-sm border px-4 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  dark
                    ? 'border-green-500 bg-accent text-accent-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                )}
              >
                <Moon className="h-4 w-4" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </Card>

          {/* Read-only Organization Card */}
          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <IconTile tint="teal" size="md">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </IconTile>
              <div>
                <h2 className="text-h2 text-foreground">Workspace</h2>
                <p className="text-meta text-muted-foreground">
                  Read-only organization configuration.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-sm bg-secondary/50 px-3.5 py-2.5">
                <dt className="text-[12px] font-semibold text-muted-foreground">Organization</dt>
                <dd className="mt-0.5 text-[14px] font-bold text-foreground">
                  {organization?.name ?? 'Resolvia'}
                </dd>
              </div>
              <div className="rounded-sm bg-secondary/50 px-3.5 py-2.5">
                <dt className="text-[12px] font-semibold text-muted-foreground">Default currency</dt>
                <dd className="mt-0.5 text-[14px] font-bold text-foreground">
                  {organization?.default_currency ?? 'INR'}
                </dd>
              </div>
              <div className="rounded-sm bg-secondary/50 px-3.5 py-2.5">
                <dt className="text-[12px] font-semibold text-muted-foreground">Timezone</dt>
                <dd className="mt-0.5 text-[14px] font-bold text-foreground">
                  {organization?.timezone ?? 'Asia/Kolkata'}
                </dd>
              </div>
              <div className="rounded-sm bg-secondary/50 px-3.5 py-2.5">
                <dt className="text-[12px] font-semibold text-muted-foreground">Peer founders</dt>
                <dd className="mt-0.5 text-[14px] font-bold tabular-nums text-foreground">
                  {orgMembers.length} active
                </dd>
              </div>
            </dl>
          </Card>
        </div>

        {/* 3. Password Update */}
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile tint="neutral" size="md">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </IconTile>
            <div>
              <h2 className="text-h2 text-foreground">Update password</h2>
              <p className="text-meta text-muted-foreground">
                Use at least 8 characters. Takes effect immediately for your founder account.
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePassword} className="space-y-4" noValidate>
            <div>
              <label htmlFor="settings-password" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                New password
              </label>
              <div className="relative">
                <Input
                  id="settings-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  className="pr-12"
                  {...passwordForm.register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordForm.formState.errors.password ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {passwordForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="settings-confirm" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Confirm new password
              </label>
              <div className="relative">
                <Input
                  id="settings-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  className="pr-12"
                  {...passwordForm.register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordForm.formState.errors.confirmPassword ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {passwordForm.formState.errors.confirmPassword.message}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="secondary"
                disabled={savingPassword}
                className="min-h-[44px]"
              >
                {savingPassword ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </form>
        </Card>

        {/* 4. Progressive Web App (PWA) Installation */}
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile tint="green" size="md">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </IconTile>
            <div>
              <h2 className="text-h2 text-foreground">App Installation (PWA)</h2>
              <p className="text-meta text-muted-foreground">
                Install Taskmaster as a standalone app on your laptop or mobile home screen.
              </p>
            </div>
          </div>

          <div className="rounded-sm bg-secondary/50 p-4">
            {isInstalled ? (
              <div className="flex items-center gap-2.5 text-[14px] font-medium text-green-700 dark:text-green-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Taskmaster is installed as a standalone app on this device.</span>
              </div>
            ) : isInstallable ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[14px] font-semibold text-foreground">Install on this device</p>
                  <p className="text-[12px] text-muted-foreground">
                    Get full-screen standalone experience, app dock icon, and fast launching.
                  </p>
                </div>
                <Button variant="primary" onClick={() => void install()} className="min-h-[44px] gap-2">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Install App</span>
                </Button>
              </div>
            ) : isIos ? (
              <div className="space-y-1 text-[13px] text-foreground">
                <p className="font-semibold">To install on iPhone or iPad:</p>
                <p className="text-muted-foreground">
                  1. Tap the <strong className="text-foreground">Share</strong> icon at the bottom of Safari.
                </p>
                <p className="text-muted-foreground">
                  2. Scroll down and tap <strong className="text-foreground">&quot;Add to Home Screen&quot;</strong>.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-1 text-[13px] text-muted-foreground">
                <p className="font-medium text-foreground">Desktop &amp; Mobile installation</p>
                <p>
                  You can install this app anytime directly from your browser. Look for the install icon in your address bar (top right on Chrome/Edge), or tap the browser menu (&vellip;) and select <strong className="text-foreground">&quot;Install app&quot;</strong> or <strong className="text-foreground">&quot;Add to Home screen&quot;</strong>.
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* 5. Developer & AI Agent Integrations (REST API / MCP / CLI) */}
        <ApiKeysManager />

        {/* 6. Notifications & Session */}
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile tint="teal" size="md">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </IconTile>
            <div>
              <h2 className="text-h2 text-foreground">Notifications &amp; session</h2>
              <p className="text-meta text-muted-foreground">
                Configure alert preferences or sign out of this browser.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <Link
              to="/notifications?tab=preferences"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>Notification preferences</span>
            </Link>

            <Button
              variant="secondary"
              onClick={() => setSignOutDialogOpen(true)}
              className="min-h-[44px] text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={signOutDialogOpen}
        onClose={() => setSignOutDialogOpen(false)}
        tone="destructive"
        title="Sign out of Taskmaster?"
        description="You can sign back in anytime with your founder email and password."
        confirmLabel="Sign out"
        isLoading={signingOut}
        onConfirm={handleConfirmSignOut}
      />
    </div>
  );
}
