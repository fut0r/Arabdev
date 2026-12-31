import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { authApi } from '@/api/auth';
import { refreshSession, registerSessionHandlers, setAccessToken } from '@/api/client';
import { useNotify } from '@/components/Notifier';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
/**
 * A non-sensitive hint that this browser has signed in before. Without it, a visitor
 * has no refresh cookie, so the startup refresh request is skipped entirely.
 */
const SESSION_HINT_KEY = 'arabdev.session';
const sessionHint = {
  get: () => {
    try {
      return localStorage.getItem(SESSION_HINT_KEY) === '1';
    } catch {
      return true;
    }
  },
  set: (value) => {
    try {
      if (value) localStorage.setItem(SESSION_HINT_KEY, '1');
      else localStorage.removeItem(SESSION_HINT_KEY);
    } catch {
      /* storage unavailable: we'll just try the refresh */
    }
  },
};
/** @type {import('react').Context<import('./session').AuthContextValue|null>} */
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  // Without the hint there is no refresh cookie to try, so the visitor is known to be anonymous.
  const [status, setStatus] = useState(() => (sessionHint.get() ? 'loading' : 'anonymous'));
  const [user, setUserState] = useState(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const notify = useNotify();
  const { t } = useTranslation();
  const { setLanguage, setAppearance, setMode } = usePreferences();
  const bootstrapped = useRef(false);
  /** A signed-in user's saved appearance settings win over this browser's defaults. */
  const applyPreferences = useCallback(
    (me) => {
      setLanguage(me.settings.language);
      setMode(me.settings.theme);
      setAppearance(me.settings);
    },
    [setLanguage, setMode, setAppearance],
  );
  // "Reduce animation" is a single attribute the stylesheet keys off.
  useEffect(() => {
    const root = document.documentElement;
    if (user?.settings.reduce_motion) root.setAttribute('data-reduce-motion', 'true');
    else root.removeAttribute('data-reduce-motion');
  }, [user?.settings.reduce_motion]);
  const acceptTokens = useCallback((data) => {
    sessionHint.set(true);
    setAccessToken(data.access_token);
    setUserState(data.user);
    setStatus('authenticated');
  }, []);
  const endSession = useCallback(() => {
    sessionHint.set(false);
    setAccessToken(null);
    setUserState(null);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient]);
  useEffect(() => {
    registerSessionHandlers({
      onTokenRefreshed: (data) => setUserState(data.user),
      onSessionEnded: () => {
        endSession();
        notify(t('auth.sessionExpired'), 'warning');
        navigate('/login', { replace: true });
      },
    });
  }, [endSession, navigate, notify, t]);
  const refreshOnStartup = useCallback(
    () =>
      refreshSession().then(
        (data) => {
          // A public route may have fetched an anonymous view during startup.
          queryClient.clear();
          acceptTokens(data);
          applyPreferences(data.user);
        },
        (error) => {
          if (error.response?.status === 401 || error.response?.status === 403) {
            endSession();
          } else {
            setStatus('unavailable');
          }
        },
      ),
    [acceptTokens, applyPreferences, endSession, queryClient],
  );
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    if (sessionHint.get()) void refreshOnStartup();
  }, [refreshOnStartup]);
  const restoreSession = useCallback(() => {
    setStatus('loading');
    return refreshOnStartup();
  }, [refreshOnStartup]);
  const start = useCallback(
    (result, withPreferences) => {
      if (result.status === 'authenticated' && result.tokens) {
        queryClient.clear();
        acceptTokens(result.tokens);
        if (withPreferences) applyPreferences(result.tokens.user);
        return { status: 'authenticated', user: result.tokens.user };
      }
      // No account is created and no session exists until the code is confirmed.
      return { status: 'verification_required', challenge: result.challenge };
    },
    [acceptTokens, applyPreferences, queryClient],
  );
  const login = useCallback(
    async (email, password, rememberMe, turnstileToken, homepage) =>
      start(await authApi.login({ email, password, remember_me: rememberMe, homepage: homepage || undefined }, turnstileToken), true),
    [start],
  );
  const register = useCallback(
    async (payload, turnstileToken) => start(await authApi.register(payload, turnstileToken), false),
    [start],
  );
  const verifyCode = useCallback(
    async (challengeId, code) => {
      const data = await authApi.verify({ challenge_id: challengeId, code });
      queryClient.clear();
      acceptTokens(data);
      applyPreferences(data.user);
      return data.user;
    },
    [acceptTokens, applyPreferences, queryClient],
  );
  const resendCode = useCallback((challengeId) => authApi.resend(challengeId), []);
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      endSession();
      navigate('/login', { replace: true });
    }
  }, [endSession, navigate]);
  const value = useMemo(
    () => ({
      status,
      restoreSession,
      user,
      login,
      register,
      verifyCode,
      resendCode,
      logout,
      acceptTokens,
      setUser: setUserState,
    }),
    [status, restoreSession, user, login, register, verifyCode, resendCode, logout, acceptTokens],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
/** The signed-in user. Only call this under a route guarded by RequireAuth. */
export function useCurrentUser() {
  const { user } = useAuth();
  if (!user) throw new Error('useCurrentUser called without a signed-in user');
  return user;
}
