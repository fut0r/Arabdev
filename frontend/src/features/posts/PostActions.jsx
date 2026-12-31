import { ButtonBase, Tooltip, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useNotify } from '@/components/Notifier';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatCount } from '@/utils/format';
import { postPath } from '@/utils/post';
import { useInteraction } from './usePostMutations';
function Action({ icon, label, count, kind, pressed, onClick, disabled }) {
  const { language } = usePreferences();
  return (
    <Tooltip title={label}>
      <ButtonBase
        className="post-action"
        data-kind={kind}
        onClick={onClick}
        disabled={disabled}
        aria-label={count !== undefined ? label + ' (' + count + ')' : label}
        aria-pressed={pressed}
      >
        {icon}
        <span className="action-text">{label}</span>
        {count > 0 && <span>{formatCount(count, language)}</span>}
      </ButtonBase>
    </Tooltip>
  );
}
export function PostActions({ post, onComment }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const interaction = useInteraction();
  const isOwn = user?.id === post.author.id;
  const href = postPath(post);
  const requireAuth = (action) => () => {
    if (!user) {
      notify(t('post.signInToInteract'), 'info');
      navigate('/login', { state: { from: href } });
      return;
    }
    action();
  };
  const share = async () => {
    const url = `${window.location.origin}${href}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title ?? 'ArabDev', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      notify(t('common.linkCopied'));
    } catch {
      /* the user closed the share sheet */
    }
  };
  return (
    <div className="post-actions">
      <Action
        icon={<Icon name="comment-o" />}
        label={t('post.comment')}
        count={post.comments_count}
        onClick={onComment ?? (() => navigate(`${href}#comments`))}
      />
      <Action
        icon={<Icon name="retweet" />}
        label={post.reposted ? t('post.undoRepost') : t('post.repost')}
        count={post.reposts_count}
        kind="repost"
        pressed={post.reposted}
        disabled={isOwn}
        onClick={requireAuth(() => interaction.mutate({ post, kind: 'repost', active: !post.reposted }))}
      />
      <Action
        icon={post.liked ? <Icon name="thumbs-up" /> : <Icon name="thumbs-o-up" />}
        label={post.liked ? t('post.unlike') : t('post.like')}
        count={post.likes_count}
        pressed={post.liked}
        onClick={requireAuth(() => interaction.mutate({ post, kind: 'like', active: !post.liked }))}
      />
      <Action
        icon={post.bookmarked ? <Icon name="bookmark" /> : <Icon name="bookmark-o" />}
        label={post.bookmarked ? t('post.removeBookmark') : t('post.bookmark')}
        pressed={post.bookmarked}
        onClick={requireAuth(() => interaction.mutate({ post, kind: 'bookmark', active: !post.bookmarked }))}
      />
      <Action icon={<Icon name="share-alt" />} label={t('post.share')} onClick={() => void share()} />
    </div>
  );
}
