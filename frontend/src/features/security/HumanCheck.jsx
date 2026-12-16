import { useEffect } from 'react';

import { registerHumanSolver } from '@/api/client';
import { useAuth } from '@/features/auth/AuthProvider';
import { useTurnstile } from './Turnstile';

function SessionCheck() {
  const { attach, getToken, reset, enabled } = useTurnstile({ action: 'human_check', mode: 'hidden' });
  useEffect(() => {
    if (!enabled) return;
    registerHumanSolver(async () => {
      try {
        return await getToken();
      } finally {
        await reset();
      }
    });
    return () => registerHumanSolver(null);
  }, [enabled, getToken, reset]);
  if (!enabled) return null;
  return (
    <div
      ref={attach}
      className="u-position-fixed u-inset-inline-0 u-bottom-80 u-md-bottom-24 u-display-flex u-justify-content-center u-pointer-events-none"
      style={{ zIndex: 1500 }}
    />
  );
}

/** Guests reading public content have no need for a session check. */
export function HumanCheck() {
  const { status } = useAuth();
  return status === 'authenticated' ? <SessionCheck /> : null;
}
