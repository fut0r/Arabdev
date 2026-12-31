import './posts.css';
import { IconButton, Link, ListItemIcon, Menu, MenuItem, Stack, Button, Chip, Dialog, DialogActions, Icon } from '@/ui';

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router';
import { RelativeTime, UserAvatar } from '@/components/common';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useNotify } from '@/components/Notifier';
import { useAuth } from '@/features/auth/AuthProvider';
import { ReportDialog } from '@/features/moderation/ReportDialog';
import { useBlockActions } from '@/features/users/BlockControls';
import { hostnameOf } from '@/utils/format';
import { postEditPath, postPath } from '@/utils/post';
import { PostContent } from './PostContent';
import { PostActions } from './PostActions';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { BookmarkEditor } from './BookmarkEditor';

import { useDeletePost } from './usePostMutations';
export function PostMenu({ post, onDeleted }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [reporting, setReporting] = useState(false);
  const blocking = useBlockActions();
  const deletion = useDeletePost(() => {
    setConfirming(false);
    onDeleted?.();
  });
  const isOwner = user?.id === post.author.id;
  const canDelete = isOwner || Boolean(user?.is_admin);
  const report = () => {
    setAnchor(null);
    if (!user) {
      navigate('/login', { state: { from: postPath(post) } });
      return;
    }
    setReporting(true);
  };
  const copyLink = async () => {
    setAnchor(null);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${postPath(post)}`);
      notify(t('common.linkCopied'));
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <>
      <IconButton
        size="small"
        aria-label={t('post.moreActions')}
        aria-haspopup="menu"
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
        className="u-color-muted u-mt-neg-4"
      >
        <Icon name="ellipsis-h" fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
      >
        {isOwner && (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              navigate(postEditPath(post));
            }}
          >
            <ListItemIcon>
              <Icon name="pencil" fontSize="small" />
            </ListItemIcon>
            {t('post.editPost')}
          </MenuItem>
        )}
        <MenuItem onClick={() => void copyLink()}>
          <ListItemIcon>
            <Icon name="link" fontSize="small" />
          </ListItemIcon>
          {t('common.copyLink')}
        </MenuItem>
        {!isOwner && (
          <MenuItem onClick={report}>
            <ListItemIcon>
              <Icon name="flag-o" fontSize="small" />
            </ListItemIcon>
            {t('report.action')}
          </MenuItem>
        )}
        {!isOwner && user && (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              blocking.ask({ id: post.author.id, username: post.author.username });
            }}
          >
            <ListItemIcon>
              <Icon name="ban" fontSize="small" />
            </ListItemIcon>
            {t('block.blockUser', { username: post.author.username })}
          </MenuItem>
        )}
        {canDelete && (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              setConfirming(true);
            }}
            className="u-color-error"
          >
            <ListItemIcon className="u-color-inherit">
              <Icon name="trash-o" fontSize="small" />
            </ListItemIcon>
            {t('post.deletePost')}
          </MenuItem>
        )}
      </Menu>
      <ConfirmDialog
        open={confirming}
        title={t('post.deleteConfirmTitle')}
        description={t('post.deleteConfirmBody')}
        confirmLabel={t('common.delete')}
        pending={deletion.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={() => deletion.mutate(post.id)}
      />
      {!isOwner && user && <ReportDialog postId={post.id} open={reporting} onClose={() => setReporting(false)} />}
      {blocking.dialog}
    </>
  );
}
export function PostImage({ post, maxHeight = 460 }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!post.image) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('community.openImage')} className="post-image">
        <img
          src={post.image.url}
          alt={post.title ? t('post.attachedImage') + ' · ' + post.title : t('post.attachedImage')}
          width={post.image.width}
          height={post.image.height}
          loading="lazy"
          decoding="async"
          style={{ maxHeight }}
        />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        aria-label={post.title || t('post.attachedImage')}
        maxWidth="xl"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={post.image.url}
          alt={post.title ?? t('post.attachedImage')}
          className="u-max-width-100pct u-max-height-85vh u-object-fit-contain"
        />
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{t('community.close')}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
export function PostLink({ url }) {
  const { t } = useTranslation();
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      onClick={(event) => event.stopPropagation()}
      aria-label={`${t('post.openLink')}: ${hostnameOf(url)}`}
      className="u-mt-12 u-display-flex u-align-items-center u-gap-12 u-px-12 u-py-10 u-border-1 u-border-color-border u-border-radius-4 u-color-text u-text-decoration-none"
    >
      <div className="u-width-36 u-height-36 u-border-radius-4 u-bgcolor-sunken u-display-grid u-place-items-center u-flex-shrink-0">
        <Icon name="link" fontSize="small" className="u-color-muted" />
      </div>
      <div className="u-min-width-0 u-flex-1">
        <p className="ad-body2 ad-truncate u-font-weight-700">{hostnameOf(url)}</p>
        <p data-color="text.secondary" dir="ltr" className="ad-caption ad-truncate u-text-align-start">
          {url}
        </p>
      </div>
      <Icon name="external-link" fontSize="small" className="u-color-muted" />
    </a>
  );
}
export function PostTags({ post }) {
  if (!post.tags.length) return null;
  return (
    <Stack direction="row" className="u-flex-wrap-wrap u-mt-10 u-gap-4">
      {post.tags.map((tag) => (
        <Link
          key={tag.slug}
          component={RouterLink}
          to={`/tags/${encodeURIComponent(tag.slug)}`}
          onClick={(event) => event.stopPropagation()}
          underline="none"
          dir="auto"
          className="u-px-6 u-py-1 u-border-radius-4 u-font-size-0-875rem u-font-weight-500 u-color-muted u-border-1 u-border-color-transparent"
        >
          <span className="u-color-link u-opacity-0-8">#</span>
          {tag.slug}
        </Link>
      ))}
    </Stack>
  );
}
export function PostByline({ post, size = 'feed' }) {
  const { t } = useTranslation();
  const profileUrl = `/u/${post.author.username}`;
  return (
    <Stack direction="row" spacing={0.75} className="u-align-items-baseline u-min-width-0 u-flex-wrap-wrap u-row-gap-0">
      <Link
        component={RouterLink}
        to={profileUrl}
        onClick={(event) => event.stopPropagation()}
        color="text.primary"
        className="u-font-weight-700"
        style={{ fontSize: size === 'page' ? '1rem' : '0.9375rem' }}
      >
        {post.author.display_name.trim() || post.author.username}
      </Link>
      <RouterLink to={`/u/${post.author.username}`} className="ad-body2" data-color="text.secondary" dir="ltr">
        @{post.author.username}
      </RouterLink>
      <span className="ad-body2" data-color="text.secondary" aria-hidden>
        ·
      </span>
      <span className="ad-body2" data-color="text.secondary">
        <RelativeTime iso={post.created_at} />
      </span>
      {post.edited_at && (
        <span className="ad-caption" data-color="text.secondary">
          ({t('post.edited')})
        </span>
      )}
    </Stack>
  );
}
function FeedPreview({ post, compact, url, titleId }) {
  const { t } = useTranslation();
  // Keep short technical posts readable in place. Long articles use the server's plain-text excerpt.
  const html = post.content_html;
  if (!compact && html && html.length <= 900 && /<(?:pre|code|blockquote|table|ol|ul|a)\b/i.test(html)) {
    return (
      <div className="post-rich-preview">
        <PostContent html={html} />
        <Link component={RouterLink} to={url} variant="body2">
          {t('common.readMore')}
        </Link>
      </div>
    );
  }
  const length = compact ? 140 : 280;
  return (
    <p dir="auto" className="post-excerpt">
      <RouterLink to={url} aria-labelledby={titleId}>
        {post.excerpt?.slice(0, length)}
        {post.excerpt?.length > length ? '…' : ''} <span className="ad-body2">{t('common.readMore')}</span>
      </RouterLink>
    </p>
  );
}
export function PostCard({ post }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { appearance } = usePreferences();
  const [organizing, setOrganizing] = useState(false);
  const url = postPath(post);
  const compact = appearance.density === 'compact';
  const titleId = useId();
  return (
    <article aria-labelledby={titleId} className="post-card">
      {post.reposted_by && (
        <p className="ad-caption u-mb-6 u-color-muted">
          <Icon name="retweet" />{' '}
          {post.reposted_by.id === user?.id ? (
            t('post.youReposted')
          ) : (
            <RouterLink to={'/u/' + post.reposted_by.username} data-color="text.secondary">
              {t('post.repostedBy', { name: post.reposted_by.display_name.trim() || post.reposted_by.username })}
            </RouterLink>
          )}
        </p>
      )}
      <header>
        <RouterLink
          to={'/u/' + post.author.username}
          aria-label={post.author.display_name.trim() || post.author.username}
        >
          <UserAvatar
            name={post.author.display_name.trim() || post.author.username}
            src={post.author.avatar_url}
            size={compact ? 36 : 44}
          />
        </RouterLink>
        <div>
          <PostByline post={post} />
          <div className="post-meta">
            <span>{t('community.' + post.kind)}</span>
            {post.kind === 'project' && post.project_status && (
              <Chip size="small" variant="outlined" label={t(`arabdev2.projectStatus_${post.project_status}`)} />
            )}
            {post.accepted_comment_id && <Chip size="small" color="success" label={t('community.solved')} />}
            <span aria-hidden>·</span>
            <span>{t('post.readTime', { count: post.reading_minutes })}</span>
          </div>
        </div>
        <PostMenu post={post} />
      </header>
      <h2 id={titleId} dir="auto">
        <Link component={RouterLink} to={url} color="inherit">
          {post.title || t('post.by', { name: post.author.display_name })}
        </Link>
      </h2>
      <FeedPreview post={post} url={url} compact={compact} titleId={titleId} />
      {!compact && <PostImage post={post} maxHeight={380} />}
      {!compact && post.link_url && <PostLink url={post.link_url} />}
      <PostTags post={post} />
      <PostActions post={post} />
      {post.bookmarked && (
        <Button size="small" onClick={() => setOrganizing(true)}>
          {t('community.organize')}
        </Button>
      )}
      {organizing && <BookmarkEditor post={post} onClose={() => setOrganizing(false)} />}
    </article>
  );
}
