import { Button } from '@/ui';
import { useTranslation } from 'react-i18next';

import { Suspense } from 'react';
import { Link, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { LoadingState } from '@/components/LoadingState';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { HumanCheck } from '@/features/security/HumanCheck';
import { HOME_PATH } from '@/site';
function SessionNotice() {
  const { status, restoreSession } = useAuth();
  const { t } = useTranslation();
  return (
    <div className="session-notice" role="status">
      {status === 'loading' ? (
        t('auth.restoring')
      ) : (
        <>
          {t('auth.restoreFailed')}
          <Button variant="outlined" onClick={restoreSession}>
            {t('common.retry')}
          </Button>
        </>
      )}
      <Link to="/">{t('nav.home')}</Link>
    </div>
  );
}

function SessionGate() {
  const { status, user } = useAuth();
  const { pathname } = useLocation();
  // OAuth must finish with the new credentials, never race the old refresh.
  if ((pathname === '/auth/github/callback' || pathname === '/auth/google/callback') && status === 'loading') {
    return <SessionNotice />;
  }
  return (
    <Suspense fallback={<LoadingState minHeight={400} />}>
      <Outlet key={user?.id ?? 'public'} />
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
  if (status === 'loading' || status === 'unavailable') return <SessionNotice />;
  if (status !== 'authenticated') {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  return children;
}
export function GuestOnly({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <SessionNotice />;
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
