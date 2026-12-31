import { Button, Chip, Link, Alert, AlertTitle, Divider, IconButton, Skeleton, Stack, TextField, Tooltip, Icon } from '@/ui';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { communityApi } from '@/api/community';
import { useNotify } from '@/components/Notifier';
import { BookmarkEditor } from '@/features/posts/BookmarkEditor';
import { useState } from 'react';

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { errorCode, errorMessage } from '@/api/errors';
import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { ErrorState, Surface, UserAvatar } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { ArticleAd } from '@/features/ads/placements';
import { useAuth } from '@/features/auth/AuthProvider';
import { CommentsSection } from '@/features/comments/Comments';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { PostActions } from '@/features/posts/PostActions';
import { PostByline, PostImage, PostLink, PostMenu, PostTags } from '@/features/posts/PostCard';
import { ArticleReader } from '@/features/posts/ArticleReader';
import { FollowButton } from '@/features/users/FollowButton';
import { useSeo, summarise } from '@/utils/seo';
import { postPath } from '@/utils/post';
import { headingFont } from '@/theme/typography';
import { HOME_PATH, SITE_URL } from '@/site';
function AppealBox({ postId }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const submit = useMutation({
    mutationFn: () => usersApi.submitAppeal({ post_id: postId, message: message.trim() }),
    onSuccess: () => {
      setSent(true);
      setOpen(false);
      notify(t('arabdev2.appealSent'));
    },
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  if (sent) return <Alert severity="success" className="u-my-12">{t('arabdev2.appealSent')}</Alert>;
  if (!open) {
    return (
      <Button size="small" variant="outlined" color="warning" className="u-my-12" onClick={() => setOpen(true)}>
        {t('arabdev2.submitAppeal')}
      </Button>
    );
  }
  return (
    <div className="u-p-12 u-my-12 u-border-1 u-border-color-border u-border-radius-4">
      <TextField
        fullWidth
        multiline
        minRows={2}
        label={t('arabdev2.appealReason')}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        slotProps={{ htmlInput: { maxLength: 2000, dir: 'auto' } }}
      />
      <Stack direction="row" spacing={1} className="u-mt-8">
        <Button
          size="small"
          variant="contained"
          disabled={message.trim().length < 10}
          loading={submit.isPending}
          onClick={() => submit.mutate()}
        >
          {t('arabdev2.submitAppeal')}
        </Button>
        <Button size="small" color="inherit" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </Button>
      </Stack>
    </div>
  );
}
/** Follow state comes from the author's profile (a post only carries a summary of its author). */
function AuthorFollowButton({ userId, username }) {
  const { user } = useAuth();
  const enabled = Boolean(user) && user?.id !== userId;
  const { data } = useQuery({
    queryKey: queryKeys.profile(username),
    queryFn: () => usersApi.profile(username),
    enabled,
    staleTime: 60_000,
  });
  if (!enabled || !data) return null;
  return <FollowButton userId={userId} username={username} following={data.is_following} />;
}
export default function PostPage() {
  const { t } = useTranslation();
  const { direction, appearance } = usePreferences();
  const navigate = useNavigate();
  const rawPostId = String(useParams().postId ?? '').trim();
  const validId = /^[0-9a-zA-Z]{1,16}$/.test(rawPostId);
  const query = useQuery({
    queryKey: ['post', rawPostId],
    queryFn: () => postsApi.get(rawPostId),
    enabled: validId,
  });
  const post = query.data;
  const canonicalPath = post ? postPath(post) : validId ? `/posts/${rawPostId}` : null;
  const code = errorCode(query.error);
  const unavailable = !validId || code === 'post_not_found' || code === 'post_under_review';
  const noindex = unavailable || Boolean(post?.under_review);
  const { user } = useAuth();
  const client = useQueryClient();
  const notify = useNotify();
  const [organizing, setOrganizing] = useState(false);
  const feature = useMutation({
    mutationFn: () => communityApi.feature(post?.id ?? rawPostId, !post?.featured),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['post', rawPostId] });
      void client.invalidateQueries({ queryKey: ['browse'] });
    },
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  const plainText = post ? post.content_html.replace(/<[^>]*>/g, ' ') : '';
  useSeo({
    title: post?.title ?? (post ? t('post.by', { name: post.author.display_name }) : null),
    description: post ? summarise(plainText) : null,
    noindex,
    canonical: canonicalPath,
    type: 'article',
    image: post?.image?.url ? new URL(post.image.url, SITE_URL).href : null,
    publishedAt: post?.created_at,
    authorName: post?.author.display_name,
    jsonLd:
      post && !noindex
        ? {
            '@context': 'https://schema.org',
            '@type': 'DiscussionForumPosting',
            headline: post.title || summarise(plainText, 80),
            articleBody: summarise(plainText, 500),
            datePublished: post.created_at,
            dateModified: post.edited_at ?? post.created_at,
            author: { '@type': 'Person', name: post.author.display_name, url: `${SITE_URL}/u/${post.author.username}` },
            url: `${SITE_URL}${postPath(post)}`,
            keywords: post.tags.map((tag) => tag.name).join(', '),
            commentCount: post.comments_count,
            interactionStatistic: {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/LikeAction',
              userInteractionCount: post.likes_count,
            },
            inLanguage: post.language === 'mul' ? ['ar', 'en'] : post.language,
          }
        : null,
  });
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(HOME_PATH));
  return (
    <Surface
      component="article"
      aria-labelledby="post-title"
      className="u-mx-auto"
      style={{ maxWidth: appearance.reading_width === 'wide' ? 1080 : 800 }}
    >
      <Stack
        direction="row"
        spacing={1}
        className="u-align-items-center u-px-8 u-py-8 u-border-bottom-1 u-border-color-border"
      >
        <Tooltip title={t('post.backToFeed')}>
          <IconButton onClick={back} aria-label={t('post.backToFeed')}>
            <Icon name="arrow-left" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
          </IconButton>
        </Tooltip>
        {post && (
          <p data-color="text.secondary" className="ad-body2 u-font-weight-700">
            {t('post.readTime', { count: post.reading_minutes })}
          </p>
        )}
      </Stack>

      {validId && query.isPending ? (
        <div className="u-p-20">
          <Stack direction="row" spacing={1.5} className="u-align-items-center">
            <Skeleton variant="circular" width={48} height={48} />
            <div className="u-flex-1">
              <Skeleton width="40%" />
              <Skeleton width="25%" />
            </div>
          </Stack>
          <Skeleton height={48} className="u-mt-16" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} />
          ))}
        </div>
      ) : unavailable || query.isError ? (
        unavailable ? (
          <EmptyState
            icon={<Icon name="search-minus" />}
            title={code === 'post_under_review' ? t('errors.post_under_review') : t('post.notFound')}
            action={{ label: t('common.goHome'), to: HOME_PATH }}
          />
        ) : (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        )
      ) : post ? (
        <>
          {post.under_review && (
            <Alert severity="warning" icon={<Icon name="eye-slash" />} className="u-border-radius-0">
              <AlertTitle className="u-font-weight-700">{t('post.underReviewTitle')}</AlertTitle>
              {t('post.underReviewBody')}
            </Alert>
          )}
          <div className="u-px-16 u-sm-px-24 u-pt-20 u-pb-12">
            <Stack direction="row" spacing={1.5} className="u-align-items-center">
              <RouterLink
                aria-label={post.author.display_name.trim() || post.author.username}
                to={`/u/${post.author.username}`}
                className="u-border-radius-50pct"
              >
                <UserAvatar name={post.author.display_name} src={post.author.avatar_url} size={48} />
              </RouterLink>
              <div className="u-flex-1 u-min-width-0">
                <PostByline post={post} size="page" />
              </div>
              <AuthorFollowButton userId={post.author.id} username={post.author.username} />
              <PostMenu post={post} onDeleted={() => navigate(HOME_PATH, { replace: true })} />
            </Stack>

            <h1
              id="post-title"
              dir="auto"
              className="ad-body1 u-font-weight-700 u-font-size-1-625rem u-md-font-size-2rem u-line-height-1-35 u-mt-20 u-mb-16"
              style={{ fontFamily: headingFont }}
            >
              {post.title || t('post.by', { name: post.author.display_name })}
            </h1>

            <Stack direction="row" className="u-gap-8 u-flex-wrap-wrap u-mb-16">
              <Chip label={t(`community.${post.kind}`)} />
              {post.kind === 'project' && post.project_status && (
                <Chip variant="outlined" label={t(`arabdev2.projectStatus_${post.project_status}`)} />
              )}
              {post.accepted_comment_id && <Chip color="success" label={t('community.solved')} />}
              {post.featured && <Chip label={t('community.featured')} />}
            </Stack>
            {post.series_id && (
              <Link component={RouterLink} to={`/series/${post.series_id}`} className="u-display-block u-mb-16">
                {post.series_title} · {t('community.part')} {post.series_order}
              </Link>
            )}
            <ArticleReader html={post.content_html} isArticle={post.kind === 'article'} />
            {post.repository_url && <PostLink url={post.repository_url} />}
            {post.demo_url && <PostLink url={post.demo_url} />}
            {post.kind === 'project' && (post.contributors?.length ?? 0) > 0 && (
              <div className="u-mt-12 u-mb-12">
                <span className="ad-caption u-font-weight-700" data-color="text.secondary" style={{ marginInlineEnd: 8 }}>
                  {t('arabdev2.contributors')}:
                </span>
                <Stack direction="row" className="u-flex-wrap-wrap u-gap-6 u-mt-6" dir="ltr">
                  {post.contributors.map((handle) => (
                    <Chip
                      key={handle}
                      size="small"
                      variant="outlined"
                      label={`@${handle}`}
                      component={RouterLink}
                      to={`/u/${handle}`}
                      clickable
                    />
                  ))}
                </Stack>
              </div>
            )}
            {post.under_review && user?.id === post.author.id && (
              <AppealBox postId={post.id} />
            )}
            {user?.is_admin && (
              <Button loading={feature.isPending} onClick={() => feature.mutate()}>
                {t(post.featured ? 'community.unfeature' : 'community.feature')}
              </Button>
            )}
            {user && <Button onClick={() => setOrganizing(true)}>{t('community.organize')}</Button>}
            {organizing && <BookmarkEditor post={post} onClose={() => setOrganizing(false)} />}
            <PostImage post={post} maxHeight={720} />
            {post.link_url && <PostLink url={post.link_url} />}
            <PostTags post={post} />
            <PostActions
              post={post}
              onComment={() => document.getElementById('comments')?.querySelector('textarea')?.focus()}
            />
          </div>
          {!query.isPlaceholderData && <ArticleAd post={post} />}
          <Divider />
          <CommentsSection post={post} />
        </>
      ) : null}
    </Surface>
  );
}
