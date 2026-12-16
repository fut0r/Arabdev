import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { DocLinks } from '@/components/DocLinks';
import { SidebarAd } from '@/features/ads/placements';
import { PopularTags } from '@/features/discovery/PopularTags';
import { RecommendedDevelopers } from '@/features/users/RecommendedDevelopers';
import { API_ORIGIN, CURRENT_YEAR } from '@/site';

export function DeveloperSuggestions() {
  const { t } = useTranslation();
  return (
    <section className="sidebar-panel">
      <div className="panel-heading">
        <h2>{t('sidebar.whoToFollow')}</h2>
        <Link to="/developers">{t('sidebar.seeMore')}</Link>
      </div>
      <RecommendedDevelopers limit={4} dense />
    </section>
  );
}

export function RightSidebar() {
  const { t } = useTranslation();
  return (
    <aside className="shell-context" aria-label={t('sidebar.whoToFollow')}>
      <DeveloperSuggestions />
      <SidebarAd />
      <section className="sidebar-panel">
        <div className="panel-heading">
          <h2>{t('sidebar.popularTags')}</h2>
        </div>
        <PopularTags limit={10} />
      </section>
      <footer className="sidebar-footer">
        <DocLinks />
        <span dir="ltr">© {CURRENT_YEAR} ArabDev</span> ·{' '}
        <a href={API_ORIGIN + '/api/docs'} target="_blank" rel="noopener">
          {t('nav.apiDocs')}
        </a>
      </footer>
    </aside>
  );
}
