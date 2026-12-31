import { Button, Chip, Divider, IconButton, Link, Stack, TextField, Tooltip, Icon } from '@/ui';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { updatePostInCaches } from '@/api/cache';
import { errorMessage } from '@/api/errors';
import { postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState, RelativeTime, UserAvatar } from '@/components/common';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { UserListSkeleton } from '@/components/LoadingState';
import { useNotify } from '@/components/Notifier';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { Pagination } from '@/components/Pagination';
import { useAuth } from '@/features/auth/AuthProvider';
import { communityApi } from '@/api/community';
const MAX_LENGTH = 2000;
const MENTION = /(@[a-zA-Z][a-zA-Z0-9_]{2,19})/g;
/**
 * Text with @mentions. Each mention is isolated as left-to-right, so "@zyad" doesn't turn
 * into "zyad@" inside Arabic sentences. split() puts the matches at odd indices.
 */
export function MentionText({ text, linkify = true }) {
  return text.split(MENTION).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    return linkify ? (
      <Link key={index} component={RouterLink} to={`/u/${part.slice(1).toLowerCase()}`} dir="ltr">
        {part}
      </Link>
    ) : (
      <bdi key={index} dir="ltr">
        {part}
      </bdi>
    );
  });
}
export function CommentText({ text }) {
  return (
    <p dir="auto" className="ad-body2 u-white-space-pre-wrap u-overflow-wrap-anywhere u-font-size-0-9375rem">
      <MentionText text={text} />
    </p>
  );
}
function CommentItem({ comment, parent, onReply, onDelete, accepted, onAccept, accepting }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <Stack component="li" direction="row" spacing={1.5} className="u-px-16 u-py-14">
      <RouterLink to={`/u/${comment.author.username}`} className="u-height-fit-content u-border-radius-50pct">
        <UserAvatar
          name={comment.author.display_name.trim() || comment.author.username}
          src={comment.author.avatar_url}
          size={34}
        />
      </RouterLink>
      <div className="u-flex-1 u-min-width-0">
        <Stack direction="row" spacing={0.75} className="u-align-items-baseline u-flex-wrap-wrap">
          <Link
            component={RouterLink}
            to={`/u/${comment.author.username}`}
            color="text.primary"
            className="u-font-weight-700"
          >
            {comment.author.display_name.trim() || comment.author.username}
          </Link>
          <RouterLink to={`/u/${comment.author.username}`} className="ad-body2" data-color="text.secondary" dir="ltr">
            @{comment.author.username}
          </RouterLink>
          <span className="ad-body2" data-color="text.secondary">
            · <RelativeTime iso={comment.created_at} />
          </span>
        </Stack>
        {accepted && <Chip color="success" size="small" label={t('community.solved')} />}
        {parent && (
          <RouterLink to={`/u/${parent.author.username}`} className="ad-caption" data-color="text.secondary">
            {t('comments.replyingTo', { username: parent.author.username })}
          </RouterLink>
        )}
        <div className="u-mt-2">
          <CommentText text={comment.content} />
        </div>
        <Stack direction="row" spacing={0.5} className="u-mt-4 u-ml-neg-8">
          {user && (
            <Button
              size="small"
              color="inherit"
              startIcon={<Icon name="reply" />}
              onClick={() => onReply(comment)}
              className="u-color-muted"
            >
              {t('comments.reply')}
            </Button>
          )}
          {onAccept && (
            <Button disabled={accepting} onClick={onAccept}>
              {t(accepted ? 'community.unaccept' : 'community.accept')}
            </Button>
          )}
          {comment.can_delete && (
            <Tooltip title={t('comments.delete')}>
              <IconButton
                size="small"
                onClick={() => onDelete(comment)}
                aria-label={t('comments.delete')}
                className="u-color-muted"
              >
                <Icon name="trash-o" fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </div>
    </Stack>
  );
}
export const CommentComposer = forwardRef(function CommentComposer(
  { postId, returnPath, replyTo, onCancelReply, onPosted },
  ref,
) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const turnstile = useTurnstile({ action: 'comment', mode: 'invisible' });
  const mutation = useMutation({
    mutationFn: async () => postsApi.addComment(postId, text.trim(), replyTo?.id, await turnstile.getToken()),
    onSuccess: () => {
      setText('');
      onCancelReply();
      updatePostInCaches(queryClient, postId, (post) => ({ ...post, comments_count: post.comments_count + 1 }));
      onPosted();
    },
    onError: (error) => notify(errorMessage(error, t), 'error'),
    onSettled: () => turnstile.reset(),
  });
  if (!user) {
    return (
      <Stack
        direction="row"
        spacing={2}
        className="u-align-items-center u-justify-content-space-between u-px-16 u-py-16"
      >
        <p className="ad-body1" data-color="text.secondary">
          {t('comments.signInPrompt')}
        </p>
        <Button component={RouterLink} to="/login" state={{ from: returnPath ?? `/posts/${postId}` }} variant="contained">
          {t('common.signIn')}
        </Button>
      </Stack>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) mutation.mutate();
      }}
      className="u-px-16 u-py-16"
    >
      <Stack direction="row" spacing={1.5}>
        <UserAvatar name={user.display_name} src={user.avatar_url} size={34} />
        <div className="u-flex-1">
          {replyTo && (
            <Chip
              size="small"
              label={t('comments.replyingTo', { username: replyTo.author.username })}
              onDelete={onCancelReply}
              deleteIcon={<Icon name="times" aria-label={t('comments.cancelReply')} />}
              className="u-mb-8"
            />
          )}
          <TextField
            inputRef={ref}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('comments.placeholder')}
            multiline
            minRows={2}
            maxRows={12}
            fullWidth
            slotProps={{ htmlInput: { maxLength: MAX_LENGTH, dir: 'auto', 'aria-label': t('comments.placeholder') } }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && text.trim()) mutation.mutate();
            }}
          />
          <TurnstileWidget handle={turnstile} className="u-mt-8" />
          <Stack direction="row" className="u-align-items-center u-justify-content-space-between u-mt-8">
            <span className="ad-caption" data-color="text.secondary">
              {t('common.characters', { count: text.length, max: MAX_LENGTH })}
            </span>
            <Button type="submit" variant="contained" disabled={!text.trim()} loading={mutation.isPending}>
              {t('comments.submit')}
            </Button>
          </Stack>
        </div>
      </Stack>
    </form>
  );
});
/** Discussion under a post: composer, then comments oldest-first, 20 per page. */
export function CommentsSection({ post }) {
  const { id: postId, public_id: publicId, comments_count: commentsCount } = post;
  const { user } = useAuth();
  const { t } = useTranslation();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [replyTo, setReplyTo] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [composer, setComposer] = useState(null);
  const query = useQuery({
    queryKey: queryKeys.comments(postId, page),
    queryFn: () => postsApi.comments(postId, page),
    placeholderData: keepPreviousData,
  });
  const invalidatePost = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.post(postId) });
    if (publicId) void queryClient.invalidateQueries({ queryKey: ['post', publicId] });
  };
  const removal = useMutation({
    mutationFn: (comment) => postsApi.deleteComment(comment.id),
    onSuccess: () => {
      setDeleting(null);
      notify(t('comments.deleted'));
      void queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      invalidatePost();
    },
    onError: (error) => notify(errorMessage(error, t), 'error'),
  });
  const onPosted = async () => {
    await queryClient.invalidateQueries({ queryKey: ['comments', postId] });
    const total = (query.data?.total ?? 0) + 1;
    setPage(Math.max(1, Math.ceil(total / 20)));
  };
  const acceptance = useMutation({
    mutationFn: (commentId) =>
      communityApi.acceptAnswer(postId, post.accepted_comment_id === commentId ? null : commentId),
    onSuccess: () => {
      invalidatePost();
      void queryClient.invalidateQueries({ queryKey: ['browse'] });
    },
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  const byId = new Map((query.data?.items ?? []).map((comment) => [comment.id, comment]));
  return (
    <section id="comments" aria-labelledby="comments-title" className="u-scroll-margin-top-80">
      <h2 id="comments-title" className="ad-h4 u-px-16 u-pt-20">
        {t('comments.title')}
        <span className="u-color-muted u-font-weight-500 u-mx-8">({commentsCount})</span>
      </h2>
      <CommentComposer
        ref={setComposer}
        postId={postId}
        returnPath={publicId ? `/posts/${publicId}` : `/posts/${postId}`}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onPosted={() => void onPosted()}
      />
      <Divider />
      {query.isPending ? (
        <UserListSkeleton count={2} />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
      ) : query.data.total === 0 ? (
        <EmptyState
          compact
          icon={<Icon name="comment-o" />}
          title={t('comments.emptyTitle')}
          description={t('comments.emptyBody')}
        />
      ) : (
        <>
          <ul className="u-list-style-none u-m-0 u-p-0" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
            {query.data.items.map((comment, index) => (
              <Fragment key={comment.id}>
                {index > 0 && <Divider component="li" role="presentation" />}
                <CommentItem
                  comment={comment}
                  accepted={post.accepted_comment_id === comment.id}
                  accepting={acceptance.isPending}
                  onAccept={
                    post.kind === 'question' && user?.id === post.author.id
                      ? () => acceptance.mutate(comment.id)
                      : undefined
                  }
                  parent={comment.parent_id ? byId.get(comment.parent_id) : undefined}
                  onReply={(target) => {
                    setReplyTo(target);
                    composer?.focus();
                  }}
                  onDelete={setDeleting}
                />
              </Fragment>
            ))}
          </ul>
          <Pagination page={page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('comments.delete')}
        description={deleting?.content.slice(0, 160) ?? ''}
        confirmLabel={t('common.delete')}
        pending={removal.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && removal.mutate(deleting)}
      />
    </section>
  );
}
