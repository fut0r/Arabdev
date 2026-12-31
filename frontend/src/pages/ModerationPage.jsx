import { Badge, Tab, Tabs, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader, Surface } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { useAuth } from '@/features/auth/AuthProvider';
import { useOpenReports } from '@/layouts/navItems';
import { useSeo } from '@/utils/seo';
import { CaseList, LinkedCase, RestrictedList } from '@/features/moderation/CaseLists';
import { SecurityCenter } from '@/features/moderation/SecurityCenter';
const TABS = ['open', 'resolved', 'restricted', 'security'];
export default function ModerationPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const openCases = useOpenReports();
  const [params, setParams] = useSearchParams();
  useSeo({ title: t('moderation.metaTitle'), noindex: true });
  const tabParam = params.get('tab');
  const tab = tabParam && TABS.includes(tabParam) ? tabParam : 'open';
  const linked = Number(params.get('report'));
  const setTab = (next) => setParams(next === 'open' ? {} : { tab: next });
  if (!user?.is_admin) {
    return (
      <Surface>
        <EmptyState icon={<Icon name="shield" />} title={t('moderation.notModerator')} />
      </Surface>
    );
  }
  return (
    <Surface>
      <PageHeader title={t('moderation.title')} subtitle={t('moderation.subtitle')} />
      <Tabs
        value={tab}
        onChange={(_, next) => setTab(next)}
        variant="scrollable"
        allowScrollButtonsMobile
        className="u-px-8 u-border-bottom-1 u-border-color-border"
      >
        <Tab
          value="open"
          label={
            <Badge color="error" badgeContent={openCases} max={99} invisible={!openCases} className="u-mr-12">
              {t('moderation.tabOpen')}
            </Badge>
          }
        />
        <Tab value="resolved" label={t('moderation.tabResolved')} />
        <Tab value="restricted" label={t('moderation.tabRestricted')} />
        <Tab value="security" label={t('arabdev2.tabSecurity')} />
      </Tabs>
      {Number.isInteger(linked) && linked > 0 ? (
        <LinkedCase reportId={linked} onDone={() => setParams({})} />
      ) : tab === 'restricted' ? (
        <RestrictedList />
      ) : tab === 'security' ? (
        <SecurityCenter />
      ) : (
        <CaseList status={tab} />
      )}
    </Surface>
  );
}
