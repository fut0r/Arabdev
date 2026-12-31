import { Divider, Stack } from '@/ui';
import { useTranslation } from 'react-i18next';
import { usePublicConfig } from '@/features/security/Turnstile';
import { GitHubButton } from './GitHubButton';
import { GoogleButton } from './GoogleButton';

export function OAuthButtons({ mode = 'login' }) {
  const { t } = useTranslation();
  const config = usePublicConfig();
  const hasGoogle = Boolean(config.data?.google_enabled);
  const hasGitHub = Boolean(config.data?.github_enabled);
  if (!hasGoogle && !hasGitHub) return null;

  return (
    <>
      <Stack spacing={1.5}>
        <GoogleButton mode={mode} size="large" fullWidth />
        <GitHubButton mode={mode} size="large" fullWidth />
      </Stack>
      <Divider className="u-my-28 u-color-muted u-font-size-0-875rem">{t('arabdev2.orWithEmail')}</Divider>
    </>
  );
}
