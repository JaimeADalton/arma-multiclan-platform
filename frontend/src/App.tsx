import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { useAuthStore } from './store/authStore';
import { useTheme } from './hooks/useTheme';
import { authService } from './services/authService';

function App() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const setAuth = useAuthStore((state) => state.setAuth);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const setAuthChecking = useAuthStore((state) => state.setAuthChecking);
  const theme = useTheme((state) => state.theme);

  // Inicializar tema
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (!isAuthenticated) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    setAuthChecking(true);

    const refreshAuth = async () => {
      try {
        const response = await authService.getMe();

        if (!cancelled) {
          setAuth(response.user);
        }
      } catch (error) {
        const requestError = error as {
          isSessionExpired?: boolean;
          response?: { status?: number };
        };
        const isTerminalAuthFailure =
          requestError.isSessionExpired === true ||
          requestError.response?.status === 401 ||
          requestError.response?.status === 403;

        if (!cancelled && isTerminalAuthFailure) {
          clearAuth();
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    };

    void refreshAuth();

    return () => {
      cancelled = true;
    };
  }, [
    clearAuth,
    isAuthenticated,
    isHydrated,
    setAuth,
    setAuthChecking,
  ]);

  return (
    <RouterProvider router={router} />
  );
}

export default App;
