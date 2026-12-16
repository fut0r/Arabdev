import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { authApi } from '@/api/auth';
import { HumanCheckUnavailable } from '@/api/errors';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { loadTurnstile } from './turnstileScript';

export function usePublicConfig() {
  return useQuery({
    queryKey: ['public-config'],
    queryFn: authApi.config,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
}

const CHALLENGE_TIMEOUT = 90_000;

/**
 * Visible forms start a check as soon as the slot mounts. For all other forms,
 * wait for a submission. Each submission consumes one response, even on failure.
 */
export function useTurnstile({ action, mode = 'visible' }) {
  const { data: config, refetch } = usePublicConfig();
  const { language, mode: themeMode, systemMode } = usePreferences();
  const [container, attach] = useState(null);
  const [revision, reload] = useState(0);
  const widget = useRef(null);
  const pending = useRef(null);
  const unavailable = useRef(false);
  const siteKey = config?.turnstile_site_key;
  const theme = themeMode === 'system' ? systemMode : themeMode;

  const finish = useCallback((token) => {
    if (!pending.current) return;
    window.clearTimeout(pending.current.timer);
    const { resolve, reject } = pending.current;
    pending.current = null;
    if (token) resolve(token);
    else reject(new HumanCheckUnavailable());
  }, []);

  useEffect(() => {
    if (!siteKey || !container) return;
    let cancelled = false;
    unavailable.current = false;
    const fail = () => {
      if (cancelled) return;
      unavailable.current = true;
      finish(null);
    };
    widget.current = loadTurnstile()
      .then((api) => {
        if (cancelled) return null;
        const id = api.render(container, {
          sitekey: siteKey,
          action,
          theme,
          language,
          size: 'flexible',
          execution: mode === 'visible' ? 'render' : 'execute',
          appearance: 'interaction-only',
          'refresh-expired': 'auto',
          callback: (token) => {
            if (cancelled) return;
            unavailable.current = false;
            finish(token);
          },
          'expired-callback': () => {
            if (!cancelled) finish(null);
          },
          'error-callback': fail,
          'timeout-callback': fail,
        });
        return id ? { api, id } : null;
      })
      .catch(() => null);
    return () => {
      cancelled = true;
      finish(null);
      void widget.current?.then((current) => current?.api.remove(current.id));
      widget.current = null;
    };
  }, [siteKey, container, action, theme, language, mode, finish, revision]);

  const reset = useCallback(async () => {
    finish(null);
    const current = await widget.current;
    if (!current) {
      if (siteKey) reload((n) => n + 1);
      return;
    }
    try {
      unavailable.current = false;
      current.api.reset(current.id);
    } catch {
      reload((n) => n + 1);
    }
  }, [siteKey, finish]);

  const getToken = useCallback(async () => {
    const settings = config ?? (await refetch()).data;
    if (!settings) throw new HumanCheckUnavailable();
    // Both keys can be absent in local development. Production enforces this at the API.
    if (!settings.turnstile_site_key) return null;
    const current = await widget.current;
    if (!current || unavailable.current || pending.current) throw new HumanCheckUnavailable();
    const { api, id } = current;
    try {
      if (api.isExpired(id)) api.reset(id);
      else {
        const response = api.getResponse(id);
        if (response) return response;
      }
      return new Promise((resolve, reject) => {
        pending.current = { resolve, reject, timer: window.setTimeout(() => finish(null), CHALLENGE_TIMEOUT) };
        // In render mode Cloudflare is already solving this widget.
        if (mode !== 'visible') {
          try {
            api.execute(id);
          } catch {
            finish(null);
          }
        }
      });
    } catch {
      throw new HumanCheckUnavailable();
    }
  }, [config, refetch, mode, finish]);

  return { attach, getToken, reset, enabled: Boolean(siteKey) };
}

export function TurnstileWidget({ handle, className = '' }) {
  const { attach, enabled } = handle;
  if (!enabled) return null;
  return <div ref={attach} className={'ad-turnstile ' + className} />;
}
