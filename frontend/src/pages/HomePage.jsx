import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { PagedPosts } from '@/features/posts/PagedPosts';
import { useDocumentTitle, usePageParam } from '@/hooks';
import { Button, Tab, Tabs } from '@/ui';
import { Icon } from '@/ui/Icon';

const TABS = ['for_you', 'following', 'latest'];

function Composer() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  return (
    <div className="feed-composer">
      <UserAvatar name={user.display_name} src={user.avatar_url} size={42} />
      <Link className="composer-prompt" to="/create">
        {t('feed.composerPrompt')}
      </Link>
      <Button component={Link} to="/create" variant="contained" startIcon={<Icon name="pencil" />}>
        {t('feed.composerAction')}
      </Button>
    </div>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = usePageParam();
  const { settings } = useCurrentUser();
  const requested = params.get('tab');
  const preferred = TABS.includes(settings.default_feed) ? settings.default_feed : 'for_you';
  const tab = TABS.includes(requested) ? requested : preferred;
  useDocumentTitle(t('feed.title'));

  const query = useQuery({
    queryKey: queryKeys.feed(tab, page),
    queryFn: () => postsApi.feed({ tab, page }),
    placeholderData: keepPreviousData,
  });
  const empty =
    tab === 'following' ? (
      <EmptyState
        icon={<Icon name="users" />}
        title={t('feed.emptyFollowingTitle')}
        description={t('feed.emptyFollowingBody')}
        action={{ label: t('feed.emptyFollowingAction'), to: '/explore' }}
      />
    ) : (
      <EmptyState
        icon={<Icon name="file-text-o" />}
        title={t('feed.emptyTitle')}
        description={t('feed.emptyBody')}
        action={{ label: t('feed.emptyAction'), to: '/create', icon: <Icon name="pencil" /> }}
      />
    );

  return (
    <section aria-label={t('feed.title')} className="home-feed">
      <Composer />
      <div className="feed-tabs">
        <Tabs
          value={tab}
          onChange={(_, value) => setParams(value === preferred ? {} : { tab: value })}
          variant="fullWidth"
          aria-label={t('feed.title')}
        >
          <Tab value="for_you" label={t('feed.tabForYou')} />
          <Tab value="following" label={t('feed.tabFollowing')} />
          <Tab value="latest" label={t('feed.tabLatest')} />
        </Tabs>
      </div>
      <PagedPosts query={query} page={page} onPageChange={setPage} empty={empty} withAds />
    </section>
  );
}
