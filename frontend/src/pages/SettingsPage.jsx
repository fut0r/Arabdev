import { Tab, Tabs, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink, Navigate, useParams } from 'react-router';
import { Surface } from '@/components/common';
import { ProfileEditor } from '@/features/profile/ProfileEditor';
import { useSeo } from '@/utils/seo';
import { layout } from '@/theme/tokens';
import { AccountSection } from '@/features/settings/AccountSection';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { ConnectedAccountsSection } from '@/features/settings/ConnectedAccountsSection';
import { NotificationsSection } from '@/features/settings/NotificationsSection';
import { PrivacySection } from '@/features/settings/PrivacySection';
import { SecuritySection } from '@/features/settings/SecuritySection';
const SECTIONS = [
  { key: 'account', icon: <Icon name="id-card-o" /> },
  { key: 'profile', icon: <Icon name="user-o" /> },
  { key: 'connected-accounts', icon: <Icon name="plug" /> },
  { key: 'security', icon: <Icon name="shield" /> },
  { key: 'appearance', icon: <Icon name="paint-brush" /> },
  { key: 'privacy', icon: <Icon name="lock" /> },
  { key: 'notifications', icon: <Icon name="bell-o" /> },
];
export default function SettingsPage() {
  const { t } = useTranslation();
  const section = useParams().section;
  useSeo({ title: t('settings.title'), noindex: true });
  if (!SECTIONS.some((item) => item.key === section)) return <Navigate to="/settings/account" replace />;
  return (
    <div className="settings-grid">
      <Surface className="u-md-position-sticky" style={{ top: layout.appBarHeight + 16 }}>
        <h1 className="ad-h3 u-px-16 u-pt-16 u-pb-0 u-md-pb-8">{t('settings.title')}</h1>
        <nav aria-label={t('settings.title')} className="u-display-none u-md-display-block u-px-8">
          {SECTIONS.map((item) => (
            <RouterLink
              key={item.key}
              to={`/settings/${item.key}`}
              aria-current={section === item.key ? 'page' : undefined}
              className="settings-link"
            >
              {item.icon}
              <span>
                <strong>
                  {item.key === 'connected-accounts' ? t('arabdev2.connectedAccounts') : t(`settings.${item.key}`)}
                </strong>
                <small>
                  {item.key === 'connected-accounts'
                    ? t('arabdev2.connectedAccountsShort')
                    : t(`settings.${item.key}Desc`)}
                </small>
              </span>
            </RouterLink>
          ))}
        </nav>
        <Tabs
          value={section}
          variant="scrollable"
          allowScrollButtonsMobile
          className="u-display-flex u-md-display-none u-px-8"
          aria-label={t('settings.title')}
        >
          {SECTIONS.map((item) => (
            <Tab
              key={item.key}
              value={item.key}
              label={item.key === 'connected-accounts' ? t('arabdev2.connectedAccounts') : t(`settings.${item.key}`)}
              component={RouterLink}
              to={`/settings/${item.key}`}
            />
          ))}
        </Tabs>
      </Surface>

      <Surface className="u-p-16 u-sm-p-24">
        {section === 'account' && <AccountSection />}
        {section === 'profile' && <ProfileEditor />}
        {section === 'connected-accounts' && <ConnectedAccountsSection />}
        {section === 'security' && <SecuritySection />}
        {section === 'appearance' && <AppearanceSection />}
        {section === 'privacy' && <PrivacySection />}
        {section === 'notifications' && <NotificationsSection />}
      </Surface>
    </div>
  );
}
