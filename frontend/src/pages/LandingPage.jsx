import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { communityApi } from '@/api/community';
import { errorMessage } from '@/api/errors';
import { TagLinks, usePopularTags } from '@/features/discovery/PopularTags';
import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { docUrls, newTab } from '@/components/DocLinks';
import { EmptyState } from '@/components/EmptyState';
import { PostListSkeleton } from '@/components/LoadingState';
import { SiteFooter } from '@/layouts/SiteFooter';
import { ErrorState } from '@/components/common';
import { hasSubstantialContent, HomepageAd } from '@/features/ads/placements';
import { useAuth } from '@/features/auth/AuthProvider';
import { PostCard } from '@/features/posts/PostCard';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { MobileNavigation } from '@/layouts/MobileNavigation';
import { Navbar } from '@/layouts/Navbar';
import { DeveloperSuggestions } from '@/layouts/RightSidebar';
import { HOME_PATH, SOURCE_URL } from '@/site';
import { Button } from '@/ui';
import { Icon } from '@/ui/Icon';
import { useSeo } from '@/utils/seo';

function TopicDirectory() {
  const { t } = useTranslation();
  const { data, isPending, isError, error, refetch } = usePopularTags();
  const topics = data?.filter((tag) => tag.posts_count > 0).slice(0, 10);
  return (
    <section id="topics" className="topic-directory" aria-labelledby="topic-heading">
      <h2 id="topic-heading">{t(topics?.length || isPending || isError ? 'sidebar.popularTags' : 'nav.quickLinks')}</h2>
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
      {topics?.length ? (
        <TagLinks topics={topics} />
      ) : isError ? (
        <ErrorState message={errorMessage(error, t)} onRetry={() => void refetch()} />
      ) : (
        isPending && <p role="status">{t('common.loading')}</p>
      )}
    </section>
  );
}

function PlatformPreview() {
  const { language, mode, systemMode } = usePreferences();
  const { t } = useTranslation();
  const scheme = mode === 'system' ? systemMode : mode;
  return (
    <div className="platform-preview">
      <img src="/screenshots/macbook-dashboard-ar-light.webp" width="1600" height="969" alt="" fetchPriority="high" />
      <img
        className="platform-screen"
        src={`/screenshots/explore-${language}-${scheme}.webp`}
        alt={t('home.screenshotAlt')}
        width="1278"
        height="832"
        fetchPriority="high"
      />
    </div>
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
        <PlatformPreview />
      </div>
    </div>
  );
}

function useLandingPosts() {
  const featured = useQuery({
    queryKey: ['browse', { sort: 'featured', page: 1 }],
    queryFn: () => communityApi.browse({ sort: 'featured', page: 1 }),
    staleTime: 60_000,
  });
  const latest = useQuery({
    queryKey: queryKeys.feed('latest', 1),
    queryFn: () => postsApi.feed({ tab: 'latest', page: 1 }),
    staleTime: 60_000,
    enabled: !featured.data?.items.length,
  });
  const hasPicks = Boolean(featured.data?.items.length);
  const source = hasPicks ? featured : latest;
  const posts = source.data?.items.slice(0, 6) ?? [];
  return { hasPicks, posts, latest, featured, eligible: source.isSuccess && hasSubstantialContent(posts) };
}

function LatestPosts({ hasPicks, posts, latest, featured }) {
  const { t } = useTranslation();
  const { user } = useAuth();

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
  const feed = useLandingPosts();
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
          <TopicDirectory />
          <div className="landing-columns">
            <LatestPosts {...feed} />
            <aside className="landing-side">
              <section className="site-guide" aria-labelledby="tool-title">
                <h2 id="tool-title">{t('bidi.title')}</h2>
                <p>{t('bidi.summary')}</p>
                <a href="/tools/bidi">{t('bidi.open')}</a>
              </section>
              <DeveloperSuggestions />
              {feed.eligible && <HomepageAd kind="display" />}
            </aside>
          </div>
          <SiteGuide />
          {feed.eligible && hasSubstantialContent(feed.posts.slice(3)) && <HomepageAd kind="banner" />}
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
      <SiteFooter />
      <MobileNavigation />
    </div>
  );
}
