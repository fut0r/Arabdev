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

function isSafeGoogleStartUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.hostname === 'accounts.google.com') return true;
    const apiOrigin = API_ORIGIN ? new URL(API_ORIGIN, window.location.origin).origin : window.location.origin;
    return url.origin === apiOrigin;
  } catch {
    return false;
  }
}

export function GoogleButton({ link = false, mode = 'login', size, fullWidth, className = '' }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [startBlocked, setStartBlocked] = useState(false);
  const config = usePublicConfig();
  const check = useTurnstile({ action: 'google_start', mode: 'invisible' });
  const needsPassword = link && user?.has_password !== false;
  const start = useMutation({
    mutationFn: async () =>
      authApi.googleStart(language, needsPassword ? password : null, await check.getToken(), link),
    onSettled: () => check.reset(),
    onSuccess: (data) => {
      if (!isSafeGoogleStartUrl(data.url)) {
        setStartBlocked(true);
        return;
      }
      window.location.assign(data.url);
    },
  });
  if (!config.data?.google_enabled) return null;
  const labelKey = link
    ? 'arabdev2.linkGoogle'
    : mode === 'register'
      ? 'arabdev2.registerGoogle'
      : 'arabdev2.loginGoogle';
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
        startIcon={<Icon name="google" />}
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
