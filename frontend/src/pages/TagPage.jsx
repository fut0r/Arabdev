import { Button, Skeleton, Stack, Icon } from '@/ui';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { communityApi } from '@/api/community';
import { useAuth } from '@/features/auth/AuthProvider';
import { useNotify } from '@/components/Notifier';
import { errorMessage } from '@/api/errors';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { discoveryApi } from '@/api/misc';
import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { Surface } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { hasNoPublicPosts, PagedPosts } from '@/features/posts/PagedPosts';
import { usePageParam } from '@/hooks';
import { useSeo } from '@/utils/seo';
export default function TagPage() {
  const { t } = useTranslation();
  const slug = (useParams().slug ?? '').toLowerCase();
  const { user } = useAuth();
  const client = useQueryClient();
  const notify = useNotify();
  const followed = useQuery({
    queryKey: ['followed-tags'],
    queryFn: communityApi.followedTags,
    enabled: Boolean(user),
  });
  const following = followed.data?.some((tag) => tag.slug === slug) ?? false;
  const toggle = useMutation({
    mutationFn: () => communityApi.followTag(slug, !following),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['followed-tags'] });
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  const [page, setPage] = usePageParam();
  const detail = useQuery({ queryKey: queryKeys.tag(slug), queryFn: () => discoveryApi.tag(slug), retry: false });
  const posts = useQuery({
    queryKey: queryKeys.tagPosts(slug, page),
    queryFn: () => postsApi.feed({ tab: 'latest', page, tag: slug }),
    placeholderData: keepPreviousData,
  });
  useSeo({
    title: `#${slug}`,
    description: t('tag.metaDescription', { tag: slug }),
    canonical: `/tags/${slug}`,
    noindex: hasNoPublicPosts(posts) || (posts.isSuccess && !posts.isPlaceholderData && posts.data.total < 2),
  });
  return (
    <Surface>
      <Stack
        direction="row"
        spacing={2}
        className="u-align-items-center u-px-20 u-py-24 u-border-bottom-1 u-border-color-border"
      >
        <div
          aria-hidden
          className="u-width-52 u-height-52 u-border-radius-4 u-display-grid u-place-items-center u-bgcolor-subtle u-color-link"
        >
          <Icon name="hashtag" />
        </div>
        <div className="u-min-width-0">
          <h1 className="ad-h2 ad-truncate" dir="auto">
            #{slug}
          </h1>
          {detail.isPending ? (
            <Skeleton width={80} />
          ) : (
            <p className="ad-body1" data-color="text.secondary">
              {t('explore.postsCount', { count: detail.data?.posts_count ?? 0 })}
            </p>
          )}
        </div>
      </Stack>
      {user && detail.data && (
        <Button className="u-m-16" loading={toggle.isPending} disabled={!followed.data} onClick={() => toggle.mutate()}>
          {t(following ? 'community.unfollowTag' : 'community.followTag')}
        </Button>
      )}
      <PagedPosts
        query={posts}
        page={page}
        onPageChange={setPage}
        adPlacement="feed"
        empty={
          <EmptyState
            icon={<Icon name="hashtag" />}
            title={t('tag.emptyTitle', { tag: slug })}
            description={t('tag.emptyBody')}
            action={{ label: t('nav.createPost'), to: '/create', icon: <Icon name="pencil" /> }}
          />
        }
      />
    </Surface>
  );
}
