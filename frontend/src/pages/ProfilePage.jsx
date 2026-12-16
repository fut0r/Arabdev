import { Button, Chip, Divider, Link, Skeleton, Stack, Tab, Tabs, Icon } from '@/ui';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { errorCode, errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { ErrorState, RelativeTime, Surface, UserAvatar } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { UserListSkeleton } from '@/components/LoadingState';
import { Pagination } from '@/components/Pagination';
import { CommentText } from '@/features/comments/Comments';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { PagedPosts } from '@/features/posts/PagedPosts';
import { BlockedNotice } from '@/features/users/BlockControls';
import { FollowButton } from '@/features/users/FollowButton';
import { ProfileMenu } from '@/features/users/ProfileMenu';
import { interestName } from '@/features/users/UserCard';
import { usePageParam } from '@/hooks';
import { useSeo, summarise } from '@/utils/seo';
import { displayFont } from '@/theme/typography';
import { formatCount, formatMonthYear, hostnameOf } from '@/utils/format';
import { HOME_PATH, SITE_URL } from '@/site';
function Stat({ value, label, to }) {
  const { language } = usePreferences();
  const content = (
    <>
      <span className="u-font-size-1-25rem u-color-text u-letter-spacing-0-02em" style={{ fontFamily: displayFont }}>
        {Number.isSafeInteger(value) && value >= 0 ? formatCount(value, language) : '—'}
      </span>{' '}
      <span className="u-color-muted u-font-size-0-9375rem">{label}</span>
    </>
  );
  return to ? (
    <Link component={RouterLink} to={to} underline="hover" color="inherit">
      {content}
    </Link>
  ) : (
    <span>{content}</span>
  );
}
function ProfileHeader({ profile }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const base = `/u/${profile.username}`;
  return (
    <div className="u-px-16 u-sm-px-24 u-pt-24 u-pb-20">
      <Stack direction="row" spacing={2} className="u-align-items-flex-start u-justify-content-space-between">
        <UserAvatar
          name={profile.display_name}
          src={profile.avatar_url}
          size={96}
          className="u-border-1 u-border-color-border"
        />
        <div className="u-pt-8">
          {profile.is_me ? (
            <Button
              component={RouterLink}
              to="/profile/edit"
              variant="outlined"
              color="inherit"
              startIcon={<Icon name="pencil" />}
            >
              {t('profile.editProfile')}
            </Button>
          ) : (
            <Stack direction="row" spacing={1}>
              {!profile.blocked && (
                <FollowButton
                  userId={profile.id}
                  username={profile.username}
                  following={profile.is_following}
                  size="medium"
                />
              )}
              <ProfileMenu profile={profile} />
            </Stack>
          )}
        </div>
      </Stack>

      <h1 className="ad-h2 u-mt-16 u-line-height-1-3">{profile.display_name.trim() || profile.username}</h1>
      <Stack direction="row" spacing={1} className="u-align-items-center">
        <p className="ad-body1" data-color="text.secondary" dir="ltr">
          @{profile.username}
        </p>
        {profile.follows_you && <Chip size="small" label={t('profile.followsYou')} />}
      </Stack>

      {profile.bio && (
        <p dir="auto" className="ad-body1 u-mt-12 u-white-space-pre-wrap u-max-width-560">
          {profile.bio}
        </p>
      )}

      <Stack direction="row" className="u-flex-wrap-wrap u-column-gap-20 u-row-gap-4 u-mt-12 u-color-muted">
        {profile.location && (
          <Stack direction="row" spacing={0.5} className="u-align-items-center">
            <Icon name="map-marker" fontSize="small" aria-label={t('profile.location')} />
            <p className="ad-body2">{profile.location}</p>
          </Stack>
        )}
        {profile.website && (
          <Stack direction="row" spacing={0.5} className="u-align-items-center">
            <Icon name="link" fontSize="small" aria-label={t('profile.website')} />
            <Link href={profile.website} target="_blank" rel="noopener noreferrer nofollow" variant="body2">
              {hostnameOf(profile.website)}
            </Link>
          </Stack>
        )}
        <Stack direction="row" spacing={0.5} className="u-align-items-center">
          <Icon name="calendar" fontSize="small" aria-hidden />
          <p className="ad-body2">{t('profile.joined', { date: formatMonthYear(profile.created_at, language) })}</p>
        </Stack>
      </Stack>

      <Stack direction="row" className="u-flex-wrap-wrap u-gap-20 u-mt-16">
        <Stat
          value={profile.following_count}
          label={t('profile.following')}
          to={profile.follow_lists_visible ? `${base}/following` : undefined}
        />
        <Stat
          value={profile.followers_count}
          label={t('profile.followers')}
          to={profile.follow_lists_visible ? `${base}/followers` : undefined}
        />
        <Stat value={profile.posts_count} label={t('profile.posts')} />
      </Stack>

      {profile.interests.length > 0 && (
        <Stack direction="row" className="u-flex-wrap-wrap u-gap-6 u-mt-16" aria-label={t('profile.interests')}>
          {profile.interests.map((interest) => (
            <Chip
              key={interest.id}
              label={interestName(interest, language)}
              size="small"
              variant="outlined"
              component={RouterLink}
              to={`/tags/${interest.slug}`}
              clickable
            />
          ))}
        </Stack>
      )}
    </div>
  );
}
function RepliesTab({ username }) {
  const { t } = useTranslation();
  const [page, setPage] = usePageParam();
  const query = useQuery({
    queryKey: queryKeys.userReplies(username, page),
    queryFn: () => usersApi.replies(username, page),
    placeholderData: (data, previous) => (previous?.queryKey[1] === username ? data : undefined),
  });
  if (query.isPending) return <UserListSkeleton count={3} />;
  if (query.isError) return <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  if (!query.data.total) {
    return (
      <EmptyState
        icon={<Icon name="comment-o" />}
        title={t('profile.emptyRepliesTitle')}
        description={t('profile.emptyRepliesBody')}
      />
    );
  }
  return (
    <>
      {query.data.items.map((reply, index) => (
        <Fragment key={reply.id}>
          {index > 0 && <Divider />}
          <div className="u-px-16 u-py-14">
            <p data-color="text.secondary" className="ad-caption u-mb-4">
              <RelativeTime iso={reply.created_at} /> ·{' '}
              <Link component={RouterLink} to={`/posts/${reply.post.id}#comments`} dir="auto">
                {t('comments.onPost', { title: reply.post.title || reply.post.excerpt })}
              </Link>
            </p>
            <CommentText text={reply.content} />
          </div>
        </Fragment>
      ))}
      <Divider />
      <Pagination page={page} pages={query.data.pages} onChange={setPage} />
    </>
  );
}
function PostsTab({ profile }) {
  const { t } = useTranslation();
  const [page, setPage] = usePageParam();
  const query = useQuery({
    queryKey: queryKeys.userPosts(profile.username, page),
    queryFn: () => usersApi.posts(profile.username, page),
    placeholderData: (data, previous) => (previous?.queryKey[1] === profile.username ? data : undefined),
  });
  return (
    <PagedPosts
      query={query}
      page={page}
      onPageChange={setPage}
      empty={
        <EmptyState
          icon={<Icon name="pencil-square-o" />}
          title={t('profile.emptyPostsTitle')}
          description={
            profile.is_me ? t('profile.emptyPostsBodyMe') : t('profile.emptyPostsBody', { username: profile.username })
          }
          action={
            profile.is_me ? { label: t('feed.emptyAction'), to: '/create', icon: <Icon name="pencil" /> } : undefined
          }
        />
      }
    />
  );
}
function SavedTab() {
  const { t } = useTranslation();
  const [page, setPage] = usePageParam();
  const query = useQuery({
    queryKey: queryKeys.bookmarks(page),
    queryFn: () => usersApi.bookmarks(page),
    placeholderData: keepPreviousData,
  });
  return (
    <PagedPosts
      query={query}
      page={page}
      onPageChange={setPage}
      empty={
        <EmptyState
          icon={<Icon name="bookmark-o" />}
          title={t('bookmarks.emptyTitle')}
          description={t('bookmarks.emptyBody')}
        />
      }
    />
  );
}
export default function ProfilePage() {
  const { t } = useTranslation();
  const username = (useParams().username ?? '').toLowerCase();
  const [params, setParams] = useSearchParams();
  const query = useQuery({ queryKey: queryKeys.profile(username), queryFn: () => usersApi.profile(username) });
  const profile = query.data;
  useSeo({
    title: profile ? `${profile.display_name} (@${profile.username})` : `@${username}`,
    description: profile?.bio
      ? summarise(profile.bio)
      : profile
        ? t('profile.metaDescription', { name: profile.display_name })
        : null,
    canonical: `/u/${username}`,
    type: 'profile',
    image: profile?.avatar_url ? `${SITE_URL}${profile.avatar_url}` : null,
    jsonLd: profile
      ? {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          mainEntity: {
            '@type': 'Person',
            name: profile.display_name,
            alternateName: `@${profile.username}`,
            description: profile.bio ?? undefined,
            url: `${SITE_URL}/u/${profile.username}`,
          },
        }
      : null,
  });
  const requested = params.get('tab');
  const tabs = profile?.is_me ? ['posts', 'replies', 'saved'] : ['posts', 'replies'];
  const tab = requested && tabs.includes(requested) ? requested : 'posts';
  if (query.isPending) {
    return (
      <Surface>
        <div className="u-p-24">
          <Skeleton variant="circular" width={96} height={96} />
          <Skeleton width="40%" height={40} className="u-mt-16" />
          <Skeleton width="25%" />
          <Skeleton width="80%" className="u-mt-16" />
        </div>
      </Surface>
    );
  }
  if (query.isError) {
    return (
      <Surface>
        {errorCode(query.error) === 'user_not_found' ? (
          <EmptyState
            icon={<Icon name="user-times" />}
            title={t('profile.notFound')}
            action={{ label: t('common.goHome'), to: HOME_PATH }}
          />
        ) : (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        )}
      </Surface>
    );
  }
  return (
    <Surface>
      <ProfileHeader profile={query.data} />
      {query.data.blocked ? (
        <BlockedNotice id={query.data.id} username={query.data.username} />
      ) : (
        <ProfileTabs
          profile={query.data}
          tab={tab}
          onChange={(value) => setParams(value === 'posts' ? {} : { tab: value })}
        />
      )}
    </Surface>
  );
}
function ProfileTabs({ profile, tab, onChange }) {
  const { t } = useTranslation();
  return (
    <>
      <Tabs
        value={tab}
        onChange={(_, value) => onChange(value)}
        variant="fullWidth"
        className="u-border-top-1 u-border-bottom-1 u-border-color-border"
      >
        <Tab value="posts" label={t('profile.posts')} />
        <Tab value="replies" label={t('profile.replies')} />
        {profile.is_me && <Tab value="saved" label={t('profile.bookmarks')} />}
      </Tabs>
      {tab === 'posts' && <PostsTab profile={profile} />}
      {tab === 'replies' && <RepliesTab username={profile.username} />}
      {tab === 'saved' && <SavedTab />}
    </>
  );
}
