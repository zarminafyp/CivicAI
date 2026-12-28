import { AlertCircle, CheckCircle2, Eye, EyeOff, ServerOff, UserPlus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import civicIntroImg from '@/assets/images/civic-intro.jpg';
import { BrandMark, Button, InputField, StatusBadge } from '@/components/common';
import { useAuth } from '@/hooks';
import type { ApiError } from '@/types';

export function RegisterPage() {
  const { register, backendConfigured } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isDuplicateEmail, setIsDuplicateEmail] = useState(false);
  const [registeredSuccess, setRegisteredSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setIsDuplicateEmail(false);

    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await register({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });
      setRegisteredSuccess(true);
    } catch (err) {
      const apiErr = err as ApiError;
      const isConflict = apiErr?.status === 409;
      setIsDuplicateEmail(isConflict);
      setSubmitError(
        isConflict
          ? apiErr?.message ||
              'An account with this email already exists. Please log in instead.'
          : apiErr?.message ||
              'Registration could not be completed. Please verify backend connectivity.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-civic-bg pt-17 text-civic-text lg:grid-cols-12">
      <div className="relative hidden overflow-hidden border-r border-civic-border bg-civic-bg-secondary p-10 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <img src={civicIntroImg} alt="" className="absolute inset-0 h-full w-full object-cover opacity-[0.14]" />
        <div className="bg-civic-grid absolute inset-0 opacity-65" />
        <div className="relative z-10">
          <BrandMark variant="light" />
        </div>
        <div className="relative z-10 max-w-md space-y-4">
          <StatusBadge label="Citizen Registration" tone="copper" />
          <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">
            Create Your CivicAI Citizen Account
          </h1>
          <p className="text-xs leading-relaxed text-civic-muted sm:text-sm">
            Create your Citizen account to submit neighborhood issues, attach photographs, and follow department progress through resolution.
          </p>
        </div>
        <p className="relative z-10 text-xs text-civic-muted">
          Officer and Admin roles are provisioned solely by authorized administrators.
        </p>
      </div>

      <div className="flex items-center justify-center px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-lg space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-civic-text sm:text-3xl">
              Citizen Registration
            </h2>
            <p className="mt-1.5 text-sm text-civic-muted">
              Complete the fields below to register as a Citizen user.
            </p>
          </div>

          {!backendConfigured && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-civic-copper/40 bg-civic-copper/10 p-4 text-xs text-civic-copper-light">
              <ServerOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Service Unavailable:</strong> Citizen registration requires an active platform server connection before new accounts can be saved.
              </p>
            </div>
          )}

          {registeredSuccess ? (
            <div className="rounded-2xl border border-civic-accent/45 bg-civic-card p-7 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-civic-accent/40 bg-civic-accent/15 text-civic-sage">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-civic-text">
                Account Created
              </h3>
              <p className="mt-2 text-sm text-civic-muted">
                Your Citizen account has been registered. Proceed to sign in.
              </p>
              <Link to="/login" className="mt-6 inline-block">
                <Button variant="primary">Continue to Sign In</Button>
              </Link>
            </div>
          ) : (
            <div className="rounded-2xl border border-civic-border bg-civic-card p-6 sm:p-7">
              {submitError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3.5 text-xs text-[#991B2B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <p>{submitError}</p>
                    {isDuplicateEmail && (
                      <Link
                        to="/login"
                        className="inline-block font-semibold text-[#123B32] underline hover:text-[#16866A]"
                      >
                        Go to Citizen Sign In &rarr;
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <InputField
                  id="reg-name"
                  label="Full Name"
                  placeholder="e.g. Ayesha Khan"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={errors.fullName}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    id="reg-email"
                    label="Email Address"
                    type="email"
                    placeholder="ayesha@example.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={errors.email}
                  />
                  <InputField
                    id="reg-phone"
                    label="Phone Number (Optional)"
                    type="tel"
                    placeholder="+92 300 0000000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <InputField
                  id="reg-address"
                  label="Residential Address (Optional)"
                  placeholder="Sector, street, city"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    id="reg-password"
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Min. 8 characters"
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

                  <InputField
                    id="reg-confirm-password"
                    label="Confirm Password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Re-enter password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    error={errors.confirmPassword}
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  isLoading={isSubmitting}
                  leftIcon={<UserPlus className="h-4 w-4" />}
                >
                  Create Citizen Account
                </Button>
              </form>
            </div>
          )}

          <p className="text-center text-sm text-civic-muted">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-civic-copper-light hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
