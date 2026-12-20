import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function ProtectedRoute() {
  const { user, loading, mode } = useAuth();
  const location = useLocation();
  if (loading) return <div className="auth-loading"><span className="loading-spinner" /> Checking your session…</div>;
  if (mode === 'unconfigured') return <Navigate to="/auth/sign-in" replace state={{ from: location, authUnavailable: true }} />;
  if (!user) return <Navigate to="/auth/sign-in" replace state={{ from: location }} />;
  return <Outlet />;
}
