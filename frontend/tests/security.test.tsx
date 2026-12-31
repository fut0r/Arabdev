import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, expect, it, vi } from 'vitest';

import { authApi } from '@/api/auth';
import { api, hasAccessToken, registerHumanSolver, registerSessionHandlers, setAccessToken } from '@/api/client';
import { HumanCheckUnavailable } from '@/api/errors';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import type { TurnstileRenderOptions } from '@/features/security/turnstileScript';
import '@/i18n';

const defaultAdapter = api.defaults.adapter;
afterEach(() => {
  delete window.turnstile;
  registerHumanSolver(null);
  setAccessToken(null);
  api.defaults.adapter = defaultAdapter;
});

function failure(config: InternalAxiosRequestConfig, status: number, code: string) {
  return new AxiosError(code, undefined, config, null, {
    status,
    config,
    headers: {},
    statusText: '',
    data: { code },
  });
}

function Form({ done, fail }) {
  const check = useTurnstile({ action: 'reset_password', mode: 'invisible' });
  return (
    <>
      <TurnstileWidget handle={check} />
      <button onClick={() => void check.getToken().then(done, fail).finally(check.reset)}>Check</button>
    </>
  );
}

it('replaces an expired challenge, surfaces failure and allows a fresh attempt', async () => {
  const done = vi.fn();
  const fail = vi.fn();
  const cache = new QueryClient();
  cache.setQueryData(['public-config'], { turnstile_site_key: 'public-site-key' });
  let callbacks: TurnstileRenderOptions;
  window.turnstile = {
    render: vi.fn((_element, options) => {
      callbacks = options;
      return 'challenge';
    }),
    reset: vi.fn(),
    remove: vi.fn(),
    execute: vi
      .fn()
      .mockImplementationOnce(() => callbacks['error-callback']?.('unavailable'))
      .mockImplementationOnce(() => callbacks.callback?.('fresh')),
    isExpired: vi.fn().mockReturnValueOnce(true).mockReturnValue(false),
    getResponse: vi.fn(),
    ready: vi.fn(),
  };
  render(
    <QueryClientProvider client={cache}>
      <PreferencesProvider>
        <Form done={done} fail={fail} />
      </PreferencesProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(window.turnstile?.render).toHaveBeenCalledOnce());
  expect(callbacks!.action).toBe('reset_password');
  fireEvent.click(screen.getByText('Check'));
  await waitFor(() => expect(fail).toHaveBeenCalledWith(expect.any(HumanCheckUnavailable)));
  expect(window.turnstile.reset).toHaveBeenCalledWith('challenge');
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Check'));
  await waitFor(() => expect(done).toHaveBeenCalledWith('fresh'));
});

it('uses dedicated tokens for GitHub login and password reset', async () => {
  const requests = [];
  api.defaults.adapter = async (config) => {
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    requests.push([config.url, config.headers['X-Turnstile-Token'], body?.link]);
    return { config, status: 200, statusText: 'OK', data: {}, headers: {} };
  };
  await authApi.githubStart('ar', undefined, 'oauth-check');
  await authApi.githubStart('ar', undefined, 'link-github', true);
  await authApi.googleStart('ar', null, 'link-google', true);
  await authApi.resetPassword({ token: 'reset-link', password: 'new', password_confirm: 'new' }, 'reset-check');
  expect(requests).toEqual([
    ['/auth/github/start', 'oauth-check', false],
    ['/auth/github/start', 'link-github', true],
    ['/auth/google/start', 'link-google', true],
    ['/auth/reset-password', 'reset-check', undefined],
  ]);
});

it('shares one session pass across writes and account export, then renews a rejected pass once', async () => {
  let solved = 0;
  const attempts = [];
  const solve = vi.fn(async () => 'turnstile');
  setAccessToken('account');
  registerHumanSolver(solve);
  api.defaults.adapter = async (config) => {
    let data = {};
    if (config.url === '/users/me/human-check') {
      expect(config.headers['X-Turnstile-Token']).toBe('turnstile');
      data = { token: 'session-' + ++solved, expires_in: 1800 };
    } else {
      const pass = config.headers['X-ArabDev-Human'];
      attempts.push([config.url, pass]);
      if (config.url === '/users/me/export' && pass === 'session-1') throw failure(config, 403, 'human_check_required');
    }
    return { config, status: 200, statusText: 'OK', headers: {}, data };
  };
  await Promise.all([api.patch('/users/me/profile', {}), api.put('/posts/5', {})]);
  expect(solve).toHaveBeenCalledOnce();
  await api.get('/users/me/export');
  expect(solve).toHaveBeenCalledTimes(2);
  expect(attempts).toContainEqual(['/users/me/profile', 'session-1']);
  expect(attempts).toContainEqual(['/posts/5', 'session-1']);
  expect(attempts.slice(-2)).toEqual([
    ['/users/me/export', 'session-1'],
    ['/users/me/export', 'session-2'],
  ]);
});

it.each([401, 403, 503])('only ends the session on explicit refresh refusal (%s)', async (status) => {
  const end = vi.fn();
  registerSessionHandlers({ onSessionEnded: end, onTokenRefreshed: vi.fn() });
  setAccessToken('active');
  api.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') throw failure(config, status, 'session_expired');
    throw failure(config, 401, 'token_invalid');
  };
  await expect(api.get('/users/me')).rejects.toBeInstanceOf(AxiosError);
  expect(hasAccessToken()).toBe(status === 503);
  expect(end).toHaveBeenCalledTimes(status === 503 ? 0 : 1);
});
