import { Stack, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { RelativeTime, UserAvatar } from '@/components/common';
import { MentionText } from '@/features/comments/Comments';
import { postPath } from '@/utils/post';
const ICONS = {
  like: { icon: 'thumbs-up', color: 'var(--ad-link)' },
  comment: { icon: 'comment', color: 'var(--ad-info)' },
  follow: { icon: 'user-plus', color: 'var(--ad-text)' },
  repost: { icon: 'retweet', color: 'var(--ad-success)' },
  mention: { icon: 'at', color: 'var(--ad-warning)' },
};
export function notificationLink(notification) {
  if (notification.type === 'follow' || !notification.post) return `/u/${notification.actor.username}`;
  return `${postPath(notification.post)}${notification.comment_excerpt ? '#comments' : ''}`;
}
/**
 * One notification. Unread items get a tinted background, a bold actor name and a
 * "New" dot with a text label — never color alone.
 */
export function NotificationItem({ notification, onOpen }) {
  const { t } = useTranslation();
  const { icon, color } = ICONS[notification.type];
  const { actor } = notification;
  const name = actor.display_name.trim() || actor.username;
  const unread = !notification.is_read;
  return (
    <div
      className="u-width-100pct u-display-flex u-align-items-flex-start u-justify-content-flex-start u-gap-12 u-px-16 u-py-14 u-text-align-start u-position-relative"
      style={{ backgroundColor: unread ? 'var(--ad-subtle)' : 'transparent' }}
    >
      <div
        className="u-width-28 u-display-flex u-justify-content-center u-pt-4 u-flex-shrink-0"
        style={{ color: color }}
      >
        <Icon name={icon} fontSize="small" />
      </div>
      <div className="u-flex-1 u-min-width-0">
        <RouterLink className="notification-actor" to={'/u/' + actor.username} onClick={onOpen}>
          <UserAvatar name={name} src={actor.avatar_url} size={32} />
          <bdi>{name}</bdi>
        </RouterLink>
        <RouterLink className="notification-detail" to={notificationLink(notification)} onClick={onOpen}>
          <p className="ad-body1 u-mt-6" style={{ fontWeight: unread ? 500 : 400 }}>
            {t(`notifications.${notification.type}`)}
          </p>
          {notification.post && (
            <p data-color="text.secondary" dir="auto" className="ad-body2 ad-truncate u-mt-2">
              {notification.post.title || notification.post.excerpt}
            </p>
          )}
          {notification.comment_excerpt && (
            <p
              dir="auto"
              className="ad-body2 u-mt-6 u-px-10 u-py-6 u-border-radius-4 u-border-1 u-border-color-border u-bgcolor-paper"
            >
              <MentionText text={notification.comment_excerpt} linkify={false} />
            </p>
          )}
          <p data-color="text.secondary" className="ad-caption u-mt-4">
            <RelativeTime iso={notification.created_at} />
          </p>
        </RouterLink>
      </div>
      {unread && (
        <Stack direction="row" spacing={0.75} className="u-align-items-center u-flex-shrink-0">
          <div className="u-width-8 u-height-8 u-border-radius-50pct u-bgcolor-accent" aria-hidden />
          <span className="ad-caption u-font-weight-700 u-color-link">{t('notifications.newBadge')}</span>
        </Stack>
      )}
    </div>
  );
}
