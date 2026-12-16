import { Alert, Divider } from '@/ui';
import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/api/auth';

import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { SettingsGroup, SettingSwitch, useSettingsUpdater } from './SettingsControls';
export function NotificationsSection() {
  const { t } = useTranslation();
  const { settings } = useCurrentUser();
  const update = useSettingsUpdater();
  const config = useQuery({ queryKey: ['public-config'], queryFn: authApi.config });
  const items = [
    { key: 'notify_likes', label: t('settings.notifyLikes') },
    { key: 'notify_comments', label: t('settings.notifyComments') },
    { key: 'notify_follows', label: t('settings.notifyFollows') },
    { key: 'notify_reposts', label: t('settings.notifyReposts') },
    { key: 'notify_mentions', label: t('settings.notifyMentions') },
  ];
  return (
    <>
      <SettingsGroup title={t('settings.notifications')} description={t('settings.notificationsHelp')}>
        {items.map((item, index) => (
          <div key={item.key}>
            {index > 0 && <Divider />}
            <SettingSwitch
              label={item.label}
              checked={Boolean(settings[item.key])}
              onChange={(value) => void update({ [item.key]: value })}
            />
          </div>
        ))}
      </SettingsGroup>
      <Divider />
      <SettingsGroup title={t('settings.emailPreferences')} description={t('settings.emailPreferencesHelp')}>
        <SettingSwitch
          label={t('settings.securityAlerts')}
          help={t('settings.securityAlertsHelp')}
          checked={settings.email_security_alerts}
          onChange={(value) => void update({ email_security_alerts: value })}
        />
        <Divider />
        <SettingSwitch
          label={t('settings.productUpdates')}
          help={t('settings.productUpdatesHelp')}
          checked={settings.email_product_updates}
          onChange={(value) => void update({ email_product_updates: value })}
        />
        {(config.data?.weekly_digest_enabled || settings.email_weekly_digest) && (
          <SettingSwitch
            label={t('community.digest')}
            help={t('community.digestHelp')}
            checked={settings.email_weekly_digest}
            onChange={(value) => void update({ email_weekly_digest: value })}
          />
        )}
        <Alert severity="info" variant="outlined" className="u-mt-16">
          {t('settings.noMarketing')}
        </Alert>
      </SettingsGroup>
    </>
  );
}
