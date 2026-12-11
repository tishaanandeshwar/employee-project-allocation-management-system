import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PublicUser, UserRole } from '../types';
import { Avatar } from './Avatar';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal,
    authStatus,
    user,
    setSession,
    logout,
    refreshAuthStatus,
    apiFetch,
    pushToast,
  } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [role, setRole] = useState<UserRole>('HR Manager');
  const [department, setDepartment] = useState('Engineering');

  // Forgot password state
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Profile edit state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileDept, setProfileDept] = useState(user?.department || '');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setProfileName(user.name);
      setProfileDept(user.department);
    }
  }, [user, authModalOpen]);

  useEffect(() => {
    setFormError(null);
    setResetStep('request');
    setPreviewCode(null);
  }, [authModalTab, authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@') || password.length < 6) {
      setFormError('Please provide a valid work email and a password of at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: trimmedEmail, password, passcode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to claim admin account');
      setSession(data.user as PublicUser, data.token as string);
      await refreshAuthStatus();
      pushToast('success', `Signed in as Admin (${data.user.name})`);
      closeAuthModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFormError('Email and password are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Sign in failed');
      setSession(data.user as PublicUser, data.token as string);
      pushToast('success', `Welcome back, ${data.user.name}`);
      closeAuthModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail.includes('@') || password.length < 6) {
      setFormError('Full name, valid email, and a 6+ character password are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
          role,
          department: department.trim() || 'Engineering',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setSession(data.user as PublicUser, data.token as string);
      await refreshAuthStatus();
      pushToast('success', `Account created (${data.user.role})`);
      closeAuthModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Request failed');
      if (data.previewResetCode) {
        setPreviewCode(data.previewResetCode);
      }
      setResetStep('confirm');
      pushToast('info', data.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Reset failed');
      pushToast('success', 'Password updated. Please sign in.');
      setResetStep('request');
      setPreviewCode(null);
      openAuthModal('login');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid or expired code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = profileName.trim();
    const trimmedDept = profileDept.trim();
    if (!trimmedName || !trimmedDept) {
      setFormError('Display name and department cannot be empty.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: trimmedName,
          department: trimmedDept,
        }),
      });
      setSession(data.user, data.token);
      pushToast('success', 'Profile updated.');
      closeAuthModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Profile update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) closeAuthModal();
      }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account & Authentication"
    >
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-md shadow-2xl border border-black/10 dark:border-white/10 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#B7E51A] flex items-center justify-center text-[#191927]">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
              {user && authModalTab === 'profile'
                ? 'Account Profile'
                : authModalTab === 'claim-admin'
                ? 'Set Up Workspace Admin'
                : authModalTab === 'register'
                ? 'Create Account'
                : authModalTab === 'forgot'
                ? 'Reset Password'
                : 'Sign In to SKILLMATCH AI'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close authentication modal"
            onClick={closeAuthModal}
            className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Tab Switcher when signed out */}
        {(!user || authModalTab !== 'profile') && (
          <div className="flex flex-wrap gap-1 p-1 bg-[#F3F5F7] dark:bg-white/[0.06] rounded-full text-xs">
            {!authStatus.adminClaimed && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  openAuthModal('claim-admin');
                }}
                className={`px-3 py-1.5 rounded-full font-medium cursor-pointer ${
                  authModalTab === 'claim-admin'
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'text-[#85858F]'
                }`}
              >
                Claim Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                openAuthModal('login');
              }}
              className={`px-3 py-1.5 rounded-full font-medium cursor-pointer ${
                authModalTab === 'login'
                  ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                  : 'text-[#85858F]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                openAuthModal('register');
              }}
              className={`px-3 py-1.5 rounded-full font-medium cursor-pointer ${
                authModalTab === 'register'
                  ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                  : 'text-[#85858F]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                openAuthModal('forgot');
              }}
              className={`px-3 py-1.5 rounded-full font-medium cursor-pointer ${
                authModalTab === 'forgot'
                  ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                  : 'text-[#85858F]'
              }`}
            >
              Forgot
            </button>
          </div>
        )}

        {formError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {formError}
          </div>
        )}

        {/* CLAIM ADMIN FORM */}
        {authModalTab === 'claim-admin' && (
          <form onSubmit={handleClaimAdmin} className="space-y-3">
            <p className="text-xs text-[#85858F] leading-relaxed">
              Initialize the primary Admin account for this workspace. Once claimed, this setup route locks automatically.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Admin Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            {authStatus.envPasscodeConfigured && (
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter configured ADMIN_PASSCODE"
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-full text-sm font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Setting up Admin...' : 'Claim Admin & Start Session'}
            </button>
          </form>
        )}

        {/* LOGIN FORM */}
        {authModalTab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-full text-sm font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* REGISTER FORM */}
        {authModalTab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@skillmatch.io"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                >
                  {!authStatus.adminClaimed && <option value="Admin">Admin</option>}
                  <option value="HR Manager">HR Manager</option>
                  <option value="Project Manager">Project Manager</option>
                  <option value="Employee">Employee</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-full text-sm font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating account...' : 'Register Account'}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {authModalTab === 'forgot' &&
          (resetStep === 'request' ? (
            <form onSubmit={handleForgotRequest} className="space-y-3">
              <p className="text-xs text-[#85858F]">
                Enter your registered account email to generate a 6-digit password reset code.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-full text-sm font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                {submitting ? 'Sending...' : 'Request Reset Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetConfirm} className="space-y-3">
              {previewCode && (
                <div className="p-3 rounded-xl bg-[#B7E51A]/20 text-xs text-[#20202B] dark:text-white">
                  Preview Reset Code: <strong className="font-mono">{previewCode}</strong>
                </div>
              )}
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder="6-digit verification code"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-full text-sm font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                Update Password
              </button>
            </form>
          ))}

        {/* PROFILE VIEW */}
        {authModalTab === 'profile' && user && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04]">
              <Avatar src={user.avatar} name={user.name} size="lg" />
              <div className="min-w-0">
                <p className="font-display font-bold text-[#20202B] dark:text-white truncate">
                  {user.name}
                </p>
                <p className="text-xs text-[#85858F] truncate">{user.email}</p>
                <p className="text-xs font-semibold text-[#191927] dark:text-[#B7E51A] mt-0.5">
                  Role: {user.role} · {user.department}
                </p>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={profileDept}
                  onChange={(e) => setProfileDept(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={logout}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  Log Out
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="px-3 py-2 rounded-full text-xs font-medium text-[#85858F] hover:text-[#20202B] dark:hover:text-white cursor-pointer"
                  >
                    Switch Account
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                  >
                    Save Profile
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
