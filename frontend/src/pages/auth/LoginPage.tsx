import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroCityPoster from '@/assets/images/hero-city.jpg';
import heroCityVideo from '@/assets/videos/civic-hero.mp4';
import { BrandMark, Button, InputField, StatusBadge } from '@/components/common';
import { useAuth } from '@/hooks';
import type { ApiError } from '@/types';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, logout, isLoading, isAuthenticated, user, backendConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasOtherRoleSession =
    !isLoading && isAuthenticated && user !== null && user.role !== 'citizen';

  useEffect(() => {
    if (!isLoading && isAuthenticated && user?.role === 'citizen') {
      navigate('/citizen/dashboard', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, user]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('civicai_remembered_email');
    if (saved) {
      setEmail(saved);
      setRememberEmail(true);
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (typeof window !== 'undefined') {
      if (rememberEmail) {
        window.localStorage.setItem('civicai_remembered_email', email.trim());
      } else {
        window.localStorage.removeItem('civicai_remembered_email');
      }
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authenticatedUser.role !== 'citizen') {
        logout();
        setSubmitError(
          'This page is exclusively for Citizen accounts. Authorized personnel must sign in via their dedicated portal URL.',
        );
        return;
      }
      navigate('/citizen/dashboard', { replace: true });
    } catch (err) {
      const apiErr = err as ApiError;
      setSubmitError(
        apiErr?.message ||
          'Sign in could not be completed. Please check your email and password or try again shortly.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="civic-ambient-bg grid min-h-screen pt-17 text-civic-text lg:grid-cols-12">
      {/* Light Visual Column */}
      <div className="relative hidden overflow-hidden border-r border-civic-border bg-civic-bg-secondary p-10 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <video
          autoPlay
          muted
          loop
          playsInline
          poster={heroCityPoster}
          className="absolute inset-0 h-full w-full object-cover opacity-[0.14]"
        >
          <source src={heroCityVideo} type="video/mp4" />
        </video>
        <div className="bg-civic-grid absolute inset-0 opacity-65" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#F7F6F0]/88 via-[#DFEAE0]/82 to-[#F7F6F0]/94" />

        <div className="relative z-10">
          <BrandMark />
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <StatusBadge label="Citizen Portal Authentication" tone="champagne" dot />
          <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">
            Citizen Sign In &amp; Issue Reporting Access.
          </h1>
          <p className="text-xs leading-relaxed text-civic-muted sm:text-sm">
            Sign in with your CivicAI Citizen account to report municipal issues, upload site photos, and track real-time department resolution updates.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-civic-muted">
          <ShieldCheck className="h-4 w-4 text-civic-teal-muted" aria-hidden="true" />
          <span>Protected Citizen account sign-in</span>
        </div>
      </div>

      {/* Right Citizen Login Form */}
      <div className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-lg space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-civic-text sm:text-3xl">
              Citizen Login
            </h2>
            <p className="mt-1 text-sm text-civic-muted">
              Sign in with your Citizen email and password to manage your complaints.
            </p>
          </div>

          <div className="civic-glass rounded-2xl p-6 sm:p-7">
            {!backendConfigured && (
              <div className="mb-5 rounded-xl border border-[#D4A451]/45 bg-[#FEF7E6] p-3.5 text-xs text-[#7A5310]">
                <strong>Service Unavailable:</strong> Citizen sign-in requires an active platform server connection.
              </div>
            )}

            {hasOtherRoleSession && user && (
              <div className="mb-5 rounded-xl border border-[#123B32]/25 bg-[#F2F6F3] p-3.5 text-xs text-[#18241F]">
                Currently signed in as <strong>{user.email}</strong> ({user.role}). Signing in below will switch your session to Citizen access, or{' '}
                <button
                  type="button"
                  onClick={logout}
                  className="cursor-pointer font-semibold text-[#123B32] underline hover:text-[#16866A]"
                >
                  sign out first
                </button>
                .
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3.5 text-xs text-[#991B2B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <InputField
                id="login-email"
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="citizen@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />

              <InputField
                id="login-password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="cursor-pointer text-civic-muted hover:text-civic-text"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 text-civic-muted">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="h-4 w-4 rounded border-civic-border bg-civic-bg-secondary accent-civic-teal"
                  />
                  Remember email on this browser
                </label>
                <Link
                  to="/register"
                  className="font-semibold text-[#123B32] hover:text-[#16866A] hover:underline"
                >
                  Citizen Sign Up &rarr;
                </Link>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isSubmitting}
                leftIcon={<Lock className="h-4 w-4" />}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Sign In as Citizen
              </Button>
            </form>
          </div>

          <p className="text-center text-xs text-civic-muted">
            New to CivicAI?{' '}
            <Link to="/register" className="font-semibold text-[#123B32] hover:text-[#16866A] hover:underline">
              Create a Citizen account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
