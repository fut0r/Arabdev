import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { DocLinks } from '@/components/DocLinks';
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

export function RightSidebar({ adTargetRef }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const showingTopics = pathname === '/explore' || pathname === '/projects';
  return (
    <aside className="shell-context" aria-label={t('sidebar.whoToFollow')}>
      <DeveloperSuggestions />
      {showingTopics && <div className="discovery-ad" ref={adTargetRef} />}
      {!showingTopics && (
        <section className="sidebar-panel">
          <div className="panel-heading">
            <h2>{t('sidebar.popularTags')}</h2>
          </div>
          <PopularTags limit={10} />
        </section>
      )}
      <div className="sidebar-footer" role="note">
        <DocLinks />
        <span dir="ltr">© {CURRENT_YEAR} ArabDev</span> ·{' '}
        <a href={API_ORIGIN + '/api/docs'} target="_blank" rel="noopener">
          {t('nav.apiDocs')}
        </a>
      </div>
    </aside>
  );
}
