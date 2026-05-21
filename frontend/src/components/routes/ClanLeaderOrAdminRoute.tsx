import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { MainLayout } from '../layout/MainLayout';
import { LoadingSpinner } from '../ui/LoadingSpinner';

interface ClanLeaderOrAdminRouteProps {
  children: React.ReactNode;
}

export function ClanLeaderOrAdminRoute({ children }: ClanLeaderOrAdminRouteProps) {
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

  if (user?.role !== 'ADMIN' && user?.role !== 'CLAN_LEADER') {
    return <Navigate to="/dashboard" replace />;
  }

  return <MainLayout>{children}</MainLayout>;
}
