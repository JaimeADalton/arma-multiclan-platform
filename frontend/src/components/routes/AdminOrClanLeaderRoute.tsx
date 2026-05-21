import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { MainLayout } from '../layout/MainLayout';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import { LoadingSpinner } from '../ui/LoadingSpinner';

interface AdminOrClanLeaderRouteProps {
  children: React.ReactNode;
}

export function AdminOrClanLeaderRoute({ children }: AdminOrClanLeaderRouteProps) {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const isAuthChecking = useAuthStore((state) => state.isAuthChecking);

  if (!isHydrated || (isAuthenticated && isAuthChecking)) {
    return <LoadingSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!hasPermission(user, PERMISSIONS.USER_VIEW)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <MainLayout>{children}</MainLayout>;
}
