import { ArrowLeft, LogOut, ShieldX } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Container } from '@/components/common';
import { getDashboardPathForRole } from '@/context';
import { useAuth } from '@/hooks';
import type { UserRole } from '@/types';

const ROLE_DASHBOARD_LABELS: Record<UserRole, string> = {
  citizen: 'Return to Citizen Dashboard',
  officer: 'Return to Officer Dashboard',
  admin: 'Return to Admin Dashboard',
};

export function AccessDeniedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleSwitchAccount = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-civic-bg pt-24 pb-20 text-civic-text">
      <Container size="narrow" className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-civic-copper/40 bg-civic-copper/15 text-civic-copper-light">
          <ShieldX className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-bold uppercase tracking-widest text-civic-copper-light">
          HTTP 403 &mdash; Forbidden
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Access Denied</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-civic-muted">
          Your authenticated role permissions do not permit access to this CivicAI portal or resource.
        </p>
        {user && (
          <p className="mx-auto mt-2 max-w-md rounded-xl border border-civic-border bg-white px-4 py-2 text-xs text-civic-text">
            Currently signed in as <strong>{user.email}</strong> (role:{' '}
            <strong className="uppercase">{user.role}</strong>). Browser tabs share one active
            session token; sign out below if you intended to use a different role.
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {user ? (
            <>
              <Link to={getDashboardPathForRole(user.role)}>
                <Button variant="primary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                  {ROLE_DASHBOARD_LABELS[user.role]}
                </Button>
              </Link>
              <Button
                variant="outline"
                onClick={handleSwitchAccount}
                leftIcon={<LogOut className="h-4 w-4" />}
              >
                Sign Out &amp; Switch Account
              </Button>
            </>
          ) : (
            <Link to="/login">
              <Button variant="primary">Sign In</Button>
            </Link>
          )}
          <Link to="/">
            <Button variant="outline">Public Home</Button>
          </Link>
        </div>
      </Container>
    </div>
  );
}
