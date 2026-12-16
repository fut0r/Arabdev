import { Divider } from '@/ui';

import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { FeedAd, feedAdAfter } from '@/features/ads/placements';
import { PostCard } from './PostCard';
export function PostList({ posts, withAds = false }) {
  const { t } = useTranslation();
  return (
    <div role="feed" aria-label={t('feed.feedLabel')} aria-busy="false">
      {posts.map((post, index) => {
        const ad = withAds ? feedAdAfter(index, posts) : null;
        return (
          <Fragment key={`${post.id}-${post.reposted_by?.id ?? 'own'}`}>
            {index > 0 && <Divider component="div" role="presentation" />}
            <PostCard post={post} />
            {ad !== null && <FeedAd key={ad} unit={ad} />}
          </Fragment>
        );
      })}
    </div>
  );
}
