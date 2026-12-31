import { Alert, Button, Chip, Divider, Stack, Icon } from '@/ui';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useNotify } from '@/components/Notifier';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { GitHubButton } from '@/features/auth/GitHubButton';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { usePublicConfig } from '@/features/security/Turnstile';
import { formatFullDate } from '@/utils/format';
import { SettingsGroup } from './SettingsControls';

export function ConnectedAccountsSection() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const user = useCurrentUser();
  const notify = useNotify();
  const client = useQueryClient();
  const config = usePublicConfig();
  const [confirmProvider, setConfirmProvider] = useState(null);

  const query = useQuery({ queryKey: ['identities'], queryFn: usersApi.identities });
  const identities = query.data ?? [];
  const github = identities.find((item) => item.provider === 'github');
  const google = identities.find((item) => item.provider === 'google');

  const disconnect = useMutation({
    mutationFn: (provider) => usersApi.disconnectIdentity(provider),
    onSuccess: () => {
      setConfirmProvider(null);
      void client.invalidateQueries({ queryKey: ['identities'] });
      void client.invalidateQueries({ queryKey: ['profile'] });
      notify(t('arabdev2.disconnected'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  const syncGitHub = useMutation({
    mutationFn: () => usersApi.syncGitHub(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['github'] });
      notify(t('arabdev2.githubSynced'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  const isOnlyMethod = (provider) =>
    user.has_password === false && identities.length === 1 && identities[0]?.provider === provider;

  return (
    <SettingsGroup title={t('arabdev2.connectedAccounts')} description={t('arabdev2.connectedAccountsHelp')}>
      {query.isError && <Alert severity="error">{errorMessage(query.error, t)}</Alert>}

      <Stack spacing={2.5}>
        <div className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
          <Stack direction="row" spacing={1.5} className="u-align-items-center u-justify-content-space-between u-flex-wrap-wrap">
            <Stack direction="row" spacing={1.5} className="u-align-items-center">
              <Icon name="github" fontSize="large" />
              <div>
                <p className="ad-body1 u-font-weight-700">GitHub</p>
                {github ? (
                  <p className="ad-body2" data-color="text.secondary" dir="ltr">
                    {github.provider_username ? `@${github.provider_username}` : github.provider_email ?? 'GitHub'} ·{' '}
                    {formatFullDate(github.created_at, language)}
                  </p>
                ) : (
                  <p className="ad-body2" data-color="text.secondary">
                    {t('arabdev2.notConnected')}
                  </p>
                )}
              </div>
            </Stack>
            <Stack direction="row" spacing={1} className="u-align-items-center">
              {github ? (
                <>
                  <Chip size="small" color="success" label={t('arabdev2.connected')} />
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    loading={syncGitHub.isPending}
                    onClick={() => syncGitHub.mutate()}
                    startIcon={<Icon name="refresh" />}
                  >
                    {t('arabdev2.syncGitHub')}
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={isOnlyMethod('github')}
                    onClick={() => setConfirmProvider('github')}
                  >
                    {t('arabdev2.disconnect')}
                  </Button>
                </>
              ) : !config.data?.github_enabled ? (
                <Chip size="small" label={t('arabdev2.providerNotConfigured')} />
              ) : null}
            </Stack>
          </Stack>
          {github && isOnlyMethod('github') && (
            <Alert severity="info" className="u-mt-12">
              {t('arabdev2.cannotDisconnectLast')}
            </Alert>
          )}
          {!github && config.data?.github_enabled && <GitHubButton link />}
          <p className="ad-caption u-mt-8" data-color="text.secondary">
            {t('arabdev2.githubScopeNote')}
          </p>
        </div>

        <Divider />

        <div className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
          <Stack direction="row" spacing={1.5} className="u-align-items-center u-justify-content-space-between u-flex-wrap-wrap">
            <Stack direction="row" spacing={1.5} className="u-align-items-center">
              <Icon name="google" fontSize="large" />
              <div>
                <p className="ad-body1 u-font-weight-700">Google</p>
                {google ? (
                  <p className="ad-body2" data-color="text.secondary" dir="ltr">
                    {google.provider_email ?? google.provider_username ?? 'Google'} ·{' '}
                    {formatFullDate(google.created_at, language)}
                  </p>
                ) : (
                  <p className="ad-body2" data-color="text.secondary">
                    {t('arabdev2.notConnected')}
                  </p>
                )}
              </div>
            </Stack>
            <Stack direction="row" spacing={1} className="u-align-items-center">
              {google ? (
                <>
                  <Chip size="small" color="success" label={t('arabdev2.connected')} />
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={isOnlyMethod('google')}
                    onClick={() => setConfirmProvider('google')}
                  >
                    {t('arabdev2.disconnect')}
                  </Button>
                </>
              ) : !config.data?.google_enabled ? (
                <Chip size="small" label={t('arabdev2.providerNotConfigured')} />
              ) : null}
            </Stack>
          </Stack>
          {google && isOnlyMethod('google') && (
            <Alert severity="info" className="u-mt-12">
              {t('arabdev2.cannotDisconnectLast')}
            </Alert>
          )}
          {!google && config.data?.google_enabled && <GoogleButton link />}
        </div>
      </Stack>

      <ConfirmDialog
        open={Boolean(confirmProvider)}
        title={t('arabdev2.disconnectConfirmTitle')}
        description={t('arabdev2.disconnectConfirmBody')}
        confirmLabel={t('arabdev2.disconnect')}
        destructive
        pending={disconnect.isPending}
        onClose={() => setConfirmProvider(null)}
        onConfirm={() => confirmProvider && disconnect.mutate(confirmProvider)}
      />
    </SettingsGroup>
  );
}
