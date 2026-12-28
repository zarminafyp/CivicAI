import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingSkeleton } from '@/components/common';
import { getLoginPathForRole } from '@/context';
import { useAuth } from '@/hooks';
import { AccessDeniedPage } from '@/pages/public';
import type { UserRole } from '@/types';

export interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children?: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl bg-civic-bg p-8">
        <LoadingSkeleton variant="card" count={4} />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    const loginPath = getLoginPathForRole(allowedRoles[0]);
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <AccessDeniedPage />;
  }

  return children ? <>{children}</> : <Outlet />;
}
