import { AlertCircle, CheckCircle2, KeyRound, Save, User } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button, Card, InputField, StatusBadge } from '@/components/common';
import { useAuth } from '@/hooks';
import { authService } from '@/services/api';
import type { ApiError } from '@/types';
import { PageHeader } from './PageHeader';

interface ProfileSecurityViewProps {
  roleBasePath: '/citizen' | '/officer' | '/admin';
}

export function ProfileSecurityView({ roleBasePath }: ProfileSecurityViewProps) {
  const { user, refreshUser, backendConfigured } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [profileStatus, setProfileStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null,
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null,
  );
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);
    if (fullName.trim().length < 2) {
      setProfileStatus({ type: 'err', msg: 'Full name must be at least 2 characters.' });
      return;
    }

    setSavingProfile(true);
    try {
      await authService.updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });
      await refreshUser();
      setProfileStatus({ type: 'ok', msg: 'Profile updated successfully.' });
    } catch (err) {
      const apiErr = err as ApiError;
      setProfileStatus({
        type: 'err',
        msg: apiErr.message || 'Unable to update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword || newPassword.length < 8) {
      setPasswordStatus({
        type: 'err',
        msg: 'Enter your current password and a new password of at least 8 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: 'err', msg: 'New passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus({
        type: 'ok',
        msg: res.message || 'Password updated successfully.',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      setPasswordStatus({
        type: 'err',
        msg: apiErr.message || 'Unable to change password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Profile & Security"
        description="Manage personal account details, address, and password credentials."
        breadcrumbs={[
          { label: 'Dashboard', to: `${roleBasePath}/dashboard` },
          { label: 'Profile & Settings' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <div className="mb-5 flex items-center gap-2.5 border-b border-civic-border pb-4">
              <User className="h-5 w-5 text-civic-sage" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-civic-text">
                Personal Information
              </h2>
            </div>

            {profileStatus && (
              <div
                role="alert"
                className={`mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
                  profileStatus.type === 'ok'
                    ? 'border-[#147D64]/35 bg-[#DDECE3] text-civic-text'
                    : 'border-[#B42334]/35 bg-[#FEECEE] text-[#991B2B]'
                }`}
              >
                {profileStatus.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#147D64]" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#B42334]" />
                )}
                <span>{profileStatus.msg}</span>
              </div>
            )}

            <form onSubmit={handleProfileSave} className="space-y-4">
              <InputField
                id="profile-name"
                label="Full Name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <InputField
                id="profile-email"
                label="Email Address"
                value={user.email}
                disabled
                hint="Primary login identifier cannot be altered here."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  id="profile-phone"
                  label="Phone Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                />
                <InputField
                  id="profile-address"
                  label="Address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Sector, street, city"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                isLoading={savingProfile}
                disabled={!backendConfigured}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Changes
              </Button>
            </form>
          </Card>

          <Card>
            <div className="mb-5 flex items-center gap-2.5 border-b border-civic-border pb-4">
              <KeyRound className="h-5 w-5 text-civic-copper" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-civic-text">
                Change Password
              </h2>
            </div>

            {passwordStatus && (
              <div
                role="alert"
                className={`mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
                  passwordStatus.type === 'ok'
                    ? 'border-[#147D64]/35 bg-[#DDECE3] text-civic-text'
                    : 'border-[#B42334]/35 bg-[#FEECEE] text-[#991B2B]'
                }`}
              >
                {passwordStatus.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#147D64]" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#B42334]" />
                )}
                <span>{passwordStatus.msg}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-4">
              <InputField
                id="current-password"
                type="password"
                label="Current Password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <InputField
                id="new-password"
                type="password"
                label="New Password"
                required
                hint="Minimum 8 characters."
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <InputField
                id="confirm-new-password"
                type="password"
                label="Confirm New Password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <Button
                type="submit"
                variant="copper"
                isLoading={savingPassword}
                disabled={!backendConfigured}
              >
                Update Password
              </Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card>
            <h2 className="font-display text-base font-bold text-civic-text">
              Account Summary
            </h2>
            <dl className="mt-4 space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between border-b border-civic-border pb-3">
                <dt className="text-civic-muted">Role</dt>
                <dd>
                  <StatusBadge role={user.role} />
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-civic-border pb-3">
                <dt className="text-civic-muted">Account Status</dt>
                <dd>
                  <StatusBadge
                    label={user.is_active ? 'Active' : 'Inactive'}
                    tone={user.is_active ? 'success' : 'neutral'}
                  />
                </dd>
              </div>
              {user.department_name && (
                <div className="flex items-center justify-between border-b border-civic-border pb-3">
                  <dt className="text-civic-muted">Department</dt>
                  <dd className="font-semibold text-civic-text">{user.department_name}</dd>
                </div>
              )}
              <div className="flex items-center justify-between">
                <dt className="text-civic-muted">Backend Auth Sync</dt>
                <dd className="font-mono text-xs text-civic-sage">
                  {backendConfigured ? 'Connected (PATCH /auth/me)' : 'Offline Mode'}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
