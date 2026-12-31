import { Alert, Button, TextField, Icon } from '@/ui';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/api/auth';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { TurnstileWidget, useTurnstile, usePublicConfig } from '@/features/security/Turnstile';
import { API_ORIGIN } from '@/site';
/**
 * The start URL comes from the API response, so it is not trusted blindly: the backend builds
 * `https://github.com/login/oauth/authorize?...`, and anything else — a compromised or spoofed
 * response pointing at a look-alike host, a `javascript:` URL, or a protocol-relative URL —
 * must not become a full-page redirect. A URL is allowed only when it is https on github.com,
 * or same-origin with the configured API base (API_ORIGIN, or the page's own origin when the
 * API is served from it).
 */
function isSafeGitHubStartUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.hostname === 'github.com') return true;
    const apiOrigin = API_ORIGIN ? new URL(API_ORIGIN, window.location.origin).origin : window.location.origin;
    return url.origin === apiOrigin;
  } catch {
    return false;
  }
}
export function GitHubButton({ link = false, mode = 'login', size, fullWidth, className = '' }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [startBlocked, setStartBlocked] = useState(false);
  const config = usePublicConfig();
  const check = useTurnstile({ action: 'github_start', mode: 'invisible' });
  const needsPassword = link && user?.has_password !== false;
  const start = useMutation({
    mutationFn: async () =>
      authApi.githubStart(language, needsPassword ? password : undefined, await check.getToken(), link),
    onSettled: () => check.reset(),
    onSuccess: (data) => {
      if (!isSafeGitHubStartUrl(data.url)) {
        setStartBlocked(true);
        return;
      }
      window.location.assign(data.url);
    },
  });
  if (!config.data?.github_enabled) return null;
  const labelKey = link
    ? 'community.linkGitHub'
    : mode === 'register'
      ? 'arabdev2.registerGitHub'
      : 'arabdev2.loginGitHub';
  return (
    <div className={className}>
      {needsPassword && (
        <div className="u-mb-12">
          <TextField
            type="password"
            autoComplete="current-password"
            label={t('auth.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
          />
        </div>
      )}
      {start.isError && (
        <Alert severity="error" className="u-mb-12">
          {errorMessage(start.error, t)}
        </Alert>
      )}
      {startBlocked && (
        <Alert severity="error" className="u-mb-12">
          {t('errors.generic')}
        </Alert>
      )}
      <Button
        variant="outlined"
        color="inherit"
        size={size}
        fullWidth={fullWidth}
        startIcon={<Icon name="github" />}
        loading={start.isPending}
        disabled={needsPassword && !password}
        onClick={() => {
          setStartBlocked(false);
          start.mutate();
        }}
      >
        {t(labelKey)}
      </Button>
      <TurnstileWidget handle={check} />
    </div>
  );
}
