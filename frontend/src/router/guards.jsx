import { LinearProgress } from '@/ui';

import { Suspense } from 'react';
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { LoadingState } from '@/components/LoadingState';
import { Logo } from '@/components/Logo';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { HumanCheck } from '@/features/security/HumanCheck';
import { HOME_PATH } from '@/site';
function Splash() {
  return (
    <div className="u-min-height-100vh u-display-grid u-place-items-center">
      <div className="u-width-180 u-text-align-center">
        <Logo size={40} to={null} />
        <LinearProgress className="u-mt-24 u-height-3 u-border-radius-4" />
      </div>
    </div>
  );
}
function SessionGate() {
  const { status } = useAuth();
  if (status === 'loading') return <Splash />;
  return (
    <Suspense fallback={<LoadingState minHeight={400} />}>
      <Outlet />
    </Suspense>
  );
}
/** Root route: providers that need the router (auth navigates on sign-out). */
export function RootRoute() {
  return (
    <AuthProvider>
      <ScrollRestoration />
      <SessionGate />
      <HumanCheck />
    </AuthProvider>
  );
}
export function RequireAuth({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status !== 'authenticated') {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  return children;
}
export function GuestOnly({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'authenticated') {
    const from = location.state?.from;
    return (
      <Navigate
        to={from && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\') ? from : HOME_PATH}
        replace
      />
    );
  }
  return children;
}
