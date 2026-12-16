import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { communityApi } from '@/api/community';
import { errorMessage } from '@/api/errors';
import { discoveryApi } from '@/api/misc';
import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { DocLinks, docUrls, newTab } from '@/components/DocLinks';
import { EmptyState } from '@/components/EmptyState';
import { PostListSkeleton } from '@/components/LoadingState';
import { Logo } from '@/components/Logo';
import { ErrorState } from '@/components/common';
import { HomepageAd } from '@/features/ads/placements';
import { useAuth } from '@/features/auth/AuthProvider';
import { PostCard } from '@/features/posts/PostCard';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { MobileNavigation } from '@/layouts/MobileNavigation';
import { Navbar } from '@/layouts/Navbar';
import { DeveloperSuggestions } from '@/layouts/RightSidebar';
import { CURRENT_YEAR, HOME_PATH, SOURCE_URL } from '@/site';
import { Button } from '@/ui';
import { Icon } from '@/ui/Icon';
import { useSeo } from '@/utils/seo';

function TopicDirectory() {
  const { t } = useTranslation();
  const { data, isPending } = useQuery({
    queryKey: queryKeys.popularTags,
    queryFn: () => discoveryApi.popularTags(20),
    staleTime: 120_000,
  });
  const topics = data?.filter((tag) => tag.posts_count > 0).slice(0, 10);
  return (
    <section className="topic-directory" aria-labelledby="topic-heading">
      <h2 id="topic-heading">{t('sidebar.popularTags')}</h2>
      {topics?.length ? (
        <ul className="topic-list">
          {topics.map((tag) => (
            <li key={tag.slug}>
              <Link to={'/tags/' + encodeURIComponent(tag.slug)}>
                <bdi>#{tag.slug}</bdi>
                <span aria-label={t('explore.postsCount', { count: tag.posts_count })}>{tag.posts_count}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">{t(isPending ? 'common.loading' : 'explore.noTags')}</p>
      )}
      <nav aria-label={t('nav.quickLinks')} className="discover-links">
        <Link to="/explore?sort=trending&days=7">
          <Icon name="line-chart" />
          {t('explore.trending')}
        </Link>
        <Link to="/explore?kind=question&unanswered=true">
          <Icon name="question-circle-o" />
          {t('community.unanswered')}
        </Link>
      </nav>
    </section>
  );
}

function Welcome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="guest-welcome">
      <div className="shell-width">
        <div className="welcome-intro">
          <h1>{t('home.title')}</h1>
          <p>{t('home.lead')}</p>
          <div className="welcome-actions">
            <Button component={Link} to={user ? HOME_PATH : '/register'} variant="contained">
              {t(user ? 'home.openApp' : 'common.signUp')}
            </Button>
            <Button component={Link} to="/explore" variant="outlined" color="inherit">
              {t('home.browse')}
            </Button>
          </div>
          {!user && <small>{t('home.note')}</small>}
        </div>
        <TopicDirectory />
      </div>
    </div>
  );
}

function LatestPosts() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const latest = useQuery({
    queryKey: queryKeys.feed('latest', 1),
    queryFn: () => postsApi.feed({ tab: 'latest', page: 1 }),
    staleTime: 60_000,
  });
  const featured = useQuery({
    queryKey: ['browse', { sort: 'featured', page: 1 }],
    queryFn: () => communityApi.browse({ sort: 'featured', page: 1 }),
  });
  const hasPicks = Boolean(featured.data?.items.length);
  const posts = (hasPicks ? featured : latest).data?.items.slice(0, 3) ?? [];

  return (
    <section className="landing-posts" aria-labelledby="latest-title">
      <div className="panel-heading">
        <h2 id="latest-title">{t(hasPicks ? 'community.featured' : 'home.latestTitle')}</h2>
        <Link to={hasPicks ? '/explore?sort=featured' : '/explore'}>{t('home.latestAll')}</Link>
      </div>
      {posts.length ? (
        <div role="feed" aria-labelledby="latest-title" aria-busy="false">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      ) : latest.isPending || featured.isPending ? (
        <PostListSkeleton count={2} />
      ) : latest.isError ? (
        <ErrorState message={errorMessage(latest.error, t)} onRetry={() => void latest.refetch()} />
      ) : (
        <EmptyState
          title={t('feed.emptyTitle')}
          icon={<Icon name="file-text-o" />}
          description={t('feed.emptyBody')}
          action={{ to: user ? '/create' : '/register', label: t('feed.emptyAction') }}
        />
      )}
    </section>
  );
}

function SiteGuide() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  return (
    <section className="site-guide" aria-labelledby="guide-heading">
      <h2 id="guide-heading">{t('home.featuresTitle')}</h2>
      <p>{t('home.featuresSub')}</p>
      <div className="guide-sections">
        {['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].map((key) => (
          <details key={key}>
            <summary>{t('home.' + key + 'Title')}</summary>
            <p>{t('home.' + key + 'Body')}</p>
          </details>
        ))}
        <details>
          <summary>{t('home.openTitle')}</summary>
          <p>
            {t('home.openBody')}{' '}
            <a href={SOURCE_URL} {...newTab}>
              {t('home.openLink')}
            </a>
          </p>
        </details>
        <details>
          <summary>{t('home.privacyTitle')}</summary>
          <p>
            {t('home.privacyBody')}{' '}
            <a href={docUrls(language).privacy} {...newTab}>
              {t('home.privacyLink')}
            </a>
          </p>
        </details>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  useSeo({ title: t('home.metaTitle'), description: t('home.lead'), canonical: '/' });
  return (
    <div className="site-shell">
      <a className="skip-content" href="#main">
        {t('common.skipToContent')}
      </a>
      <Navbar />
      <main id="main" tabIndex={-1}>
        <Welcome />
        <div className="shell-width landing-body">
          <div className="landing-columns">
            <LatestPosts />
            <aside className="landing-side">
              <DeveloperSuggestions />
              <HomepageAd kind="display" />
            </aside>
          </div>
          <SiteGuide />
          <HomepageAd kind="banner" />
          <section className="publish-invitation">
            <div>
              <h2>{t('home.finalTitle')}</h2>
              {!user && <p>{t('home.finalBody')}</p>}
            </div>
            <Button component={Link} variant="contained" to={user ? '/create' : '/register'}>
              {t(user ? 'nav.createPost' : 'common.signUp')}
            </Button>
          </section>
        </div>
      </main>
      <footer className="shell-footer">
        <div className="shell-width">
          <div>
            <Logo size={22} to={null} />
            <small>
              © {CURRENT_YEAR} ArabDev · {t('home.footerAbout')}
            </small>
          </div>
          <DocLinks />
        </div>
      </footer>
      <MobileNavigation />
    </div>
  );
}
