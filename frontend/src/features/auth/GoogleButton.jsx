import { Alert, Button, Stack, TextField, Icon } from '@/ui';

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

export function GoogleButton({ link = false }) {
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
  return (
    <Stack spacing={2} className="u-my-8">
      {needsPassword && (
        <TextField
          type="password"
          autoComplete="current-password"
          label={t('auth.password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      )}
      <TurnstileWidget handle={check} />
      {start.isError && <Alert severity="error">{errorMessage(start.error, t)}</Alert>}
      {startBlocked && <Alert severity="error">{t('errors.generic')}</Alert>}
      <Button
        variant="outlined"
        color="inherit"
        startIcon={<Icon name="google" />}
        loading={start.isPending}
        disabled={needsPassword && !password}
        onClick={() => {
          setStartBlocked(false);
          start.mutate();
        }}
      >
        {t(link ? 'arabdev2.linkGoogle' : 'arabdev2.continueGoogle')}
      </Button>
    </Stack>
  );
}
