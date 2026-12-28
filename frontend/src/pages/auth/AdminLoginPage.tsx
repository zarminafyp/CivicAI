import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroCityPoster from '@/assets/images/hero-city.jpg';
import heroCityVideo from '@/assets/videos/civic-hero.mp4';
import { BrandMark, Button, InputField, StatusBadge } from '@/components/common';
import { useAuth } from '@/hooks';
import type { ApiError } from '@/types';
import { getResolvedApiBaseUrl } from '@/utils';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { login, logout, isLoading, isAuthenticated, user, backendConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasOtherRoleSession = !isLoading && isAuthenticated && user !== null && user.role !== 'admin';

  useEffect(() => {
    if (!isLoading && isAuthenticated && user?.role === 'admin') {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid administrator email address.';
    }
    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authenticatedUser.role !== 'admin') {
        logout();
        setSubmitError(
          'Access denied: Administrator privileges verified from GET /api/v1/auth/me are required to enter the Admin Governance Portal.',
        );
        return;
      }
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      const apiErr = err as ApiError;
      setSubmitError(
        apiErr?.message ||
          'Administrator authentication failed. Check credentials and FastAPI backend status.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="civic-ambient-bg grid min-h-screen text-civic-text lg:grid-cols-12">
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
          <Link to="/" aria-label="CivicAI Public Site">
            <BrandMark />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <StatusBadge label="Restricted Governance Access" tone="burgundy" dot />
          <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">
            CivicAI Administrator Portal Authentication
          </h1>
          <p className="text-xs leading-relaxed text-civic-muted sm:text-sm">
            Direct entry for authorized municipal administrators overseeing AI department classification, eligible officer assignment, SLA escalations, and DBSCAN hotspot telemetry.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-civic-muted">
          <ShieldCheck className="h-4 w-4 text-[#16866A]" aria-hidden="true" />
          <span>Role enforced via server-side JWT &amp; RBAC verification</span>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-md space-y-6">
          <div>
            <StatusBadge label="Admin Portal" tone="burgundy" />
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-civic-text sm:text-3xl">
              Administrator Sign In
            </h2>
            <p className="mt-1 text-sm text-civic-muted">
              Sign in with your administrator credentials.
            </p>
          </div>

          <div className="civic-glass rounded-2xl p-6 sm:p-7">
            {!backendConfigured && (
              <div className="mb-5 rounded-xl border border-[#D4A451]/45 bg-[#FEF7E6] p-3.5 text-xs text-[#7A5310]">
                <strong>Backend Required:</strong> Configure{' '}
                <code className="font-mono">VITE_API_BASE_URL={getResolvedApiBaseUrl()}</code> to authenticate administrators.
              </div>
            )}

            {hasOtherRoleSession && user && (
              <div className="mb-5 rounded-xl border border-[#123B32]/25 bg-[#F2F6F3] p-3.5 text-xs text-[#18241F]">
                Currently signed in as <strong>{user.email}</strong> ({user.role}). Signing in below will switch your session to the Admin Portal, or{' '}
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
                id="admin-login-email"
                label="Administrator Email"
                type="email"
                autoComplete="email"
                placeholder="admin@municipality.gov"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />

              <InputField
                id="admin-login-password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter administrator password"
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

              <Button
                type="submit"
                variant="burgundy"
                size="lg"
                fullWidth
                isLoading={isSubmitting}
                leftIcon={<Lock className="h-4 w-4" />}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Sign In to Admin Portal
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
