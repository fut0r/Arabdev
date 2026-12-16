import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

import { HumanCheckUnavailable } from '@/api/errors';
import i18n from '@/i18n';
import { API_ORIGIN } from '@/site';
import type { ApiErrorBody, TokenResponse } from '@/types/api';

/**
 * The access token lives in memory only. The refresh token is an httpOnly cookie scoped
 * to /api/v1/auth, so JavaScript never sees it. On a 401 the client refreshes once
 * (shared by all concurrent requests) and retries.
 */
let accessToken: string | null = null;
let sessionVersion = 0;
let refreshInFlight: Promise<TokenResponse> | null = null;
let onSessionEnded: (() => void) | null = null;
let onTokenRefreshed: ((data: TokenResponse) => void) | null = null;

/**
 * The human pass (backend/app/services/human_check.py): proof that a browser solved an invisible
 * Turnstile check in the last 30 minutes, sent with requests that change something. When the
 * server asks for one, the solver registered by <HumanCheck /> runs Turnstile and the request
 * is repeated once, so people never see this happen.
 */
const HUMAN_HEADER = 'X-ArabDev-Human';
let humanPass: { token: string; expiresAt: number } | null = null;
let humanSolver: (() => Promise<string | null>) | null = null;
let humanInFlight: Promise<string> | null = null;

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api/v1`,
  withCredentials: true,
  timeout: 20_000,
  headers: { 'X-ArabDev-Client': 'web' },
});

/** Cloudflare Turnstile proves a browser is behind the request; the header is dropped
 * when there is no token, so endpoints that do not ask for one are unaffected. */
export function turnstileHeaders(token?: string | null): Record<string, string> | undefined {
  return token ? { 'X-Turnstile-Token': token } : undefined;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
  // Login, logout and password updates invalidate pending work from the previous session.
  sessionVersion++;
  humanPass = null;
  humanInFlight = null;
  refreshInFlight = null;
}

export function hasAccessToken() {
  return accessToken !== null;
}

export function registerSessionHandlers(handlers: {
  onSessionEnded: () => void;
  onTokenRefreshed: (data: TokenResponse) => void;
}) {
  onSessionEnded = handlers.onSessionEnded;
  onTokenRefreshed = handlers.onTokenRefreshed;
}

export function refreshSession(): Promise<TokenResponse> {
  if (!refreshInFlight) {
    const version = sessionVersion;
    refreshInFlight = api
      .post<TokenResponse>('/auth/refresh', null, { skipAuthRefresh: true } as AxiosRequestConfig)
      .then((response) => {
        if (version !== sessionVersion) throw new axios.CanceledError('Session changed');
        accessToken = response.data.access_token;
        onTokenRefreshed?.(response.data);
        return response.data;
      })
      .finally(() => {
        if (version === sessionVersion) refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export function registerHumanSolver(solver: (() => Promise<string | null>) | null) {
  humanSolver = solver;
}

/** Solve the check and trade the token for a pass; concurrent callers share one attempt. */
export function obtainHumanPass(): Promise<string> {
  if (!humanInFlight) {
    const version = sessionVersion;
    humanInFlight = (async () => {
      const turnstileToken = humanSolver ? await humanSolver() : null;
      if (version !== sessionVersion) throw new axios.CanceledError('Session changed');
      if (!turnstileToken) throw new HumanCheckUnavailable();
      const { data } = await api.post<{ token: string; expires_in: number }>('/users/me/human-check', null, {
        headers: turnstileHeaders(turnstileToken),
      });
      if (version !== sessionVersion) throw new axios.CanceledError('Session changed');
      humanPass = { token: data.token, expiresAt: Date.now() + data.expires_in * 1000 };
      return data.token;
    })().finally(() => {
      if (version === sessionVersion) humanInFlight = null;
    });
  }
  return humanInFlight;
}

const READS = new Set(['get', 'head', 'options']);

api.interceptors.request.use(async (config) => {
  config.sessionVersion ??= sessionVersion;
  if (config.sessionVersion !== sessionVersion) throw new axios.CanceledError('Session changed');
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  config.headers['Accept-Language'] = i18n.language;
  // The export is a protected read. Authentication and fresh action-specific
  // challenges do not use the session pass.
  const path = config.url ?? '';
  const write = !READS.has((config.method ?? 'get').toLowerCase());
  if (
    accessToken &&
    humanSolver &&
    (write || path === '/users/me/export') &&
    !path.startsWith('/auth/') &&
    !path.startsWith('/notifications') &&
    !path.endsWith('/verify') &&
    !config.headers.has('X-Turnstile-Token')
  ) {
    config.headers[HUMAN_HEADER] =
      humanPass && humanPass.expiresAt - Date.now() > 30_000 ? humanPass.token : await obtainHumanPass();
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & {
  _retried?: boolean;
  _humanRetried?: boolean;
  skipAuthRefresh?: boolean;
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetriableConfig | undefined;
    if (!config || config.sessionVersion !== sessionVersion) return Promise.reject(error);
    const response = error.response;
    if (response && response.data instanceof Blob && response.data.type.startsWith('application/json')) {
      const body = await response.data.text();
      try {
        response.data = JSON.parse(body);
      } catch {
        return Promise.reject(error);
      }
    }
    const code = response?.data?.code;

    if (code === 'human_check_required' && !config._humanRetried && humanSolver) {
      config._humanRetried = true;
      if (humanPass?.token === config.headers[HUMAN_HEADER]) humanPass = null;
      config.headers[HUMAN_HEADER] = humanPass?.token ?? (await obtainHumanPass());
      return api(config);
    }
    const isAuthFailure = error.response?.status === 401 && (code === 'token_invalid' || code === 'not_authenticated');

    if (!isAuthFailure || config._retried || config.skipAuthRefresh || !accessToken) {
      return Promise.reject(error);
    }
    config._retried = true;
    try {
      if (config.headers.Authorization === `Bearer ${accessToken}`) await refreshSession();
      return api(config);
    } catch (refreshError) {
      const status = axios.isAxiosError(refreshError) ? refreshError.response?.status : undefined;
      if (config.sessionVersion === sessionVersion && (status === 401 || status === 403)) {
        setAccessToken(null);
        onSessionEnded?.();
      }
      return Promise.reject(refreshError);
    }
  },
);

declare module 'axios' {
  interface AxiosRequestConfig {
    sessionVersion?: number;
    skipAuthRefresh?: boolean;
  }
}
