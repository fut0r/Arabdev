import { Divider } from '@/ui';

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { ErrorState } from '@/components/common';
import { PostListSkeleton } from '@/components/LoadingState';
import { Pagination } from '@/components/Pagination';
import { DiscoveryAd, hasSubstantialContent } from '@/features/ads/placements';
import { PostList } from './PostList';

/** Never mark a route empty while fetching or correcting a stale page number. */
export function hasNoPublicPosts(query) {
  if (!query.isSuccess || query.isFetching || query.isPlaceholderData) return false;
  const { items, total } = query.data;
  return total === 0 || (items.length > 0 && items.every((post) => post.under_review));
}

/** Loading, error, empty and paginated states for any server-paginated list of posts. */
export function PagedPosts({ query, page, onPageChange, empty, adPlacement }) {
  const { t } = useTranslation();
  const data = query.data;
  // A stale link to a page that no longer exists (e.g. ?page=9 after deletions): go to the last page.
  useEffect(() => {
    if (data && data.total > 0 && data.items.length === 0 && page > data.pages) onPageChange(data.pages);
  }, [data, page, onPageChange]);
  if (query.isPending) return <PostListSkeleton />;
  if (query.isError) return <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  if (!data || data.total === 0) return <>{empty}</>;
  const placement = query.isPlaceholderData ? null : adPlacement;
  return (
    <div
      style={{ opacity: query.isPlaceholderData ? 0.55 : 1, transition: 'opacity 150ms' }}
      aria-busy={query.isPlaceholderData}
    >
      <PostList posts={data.items} withAds={placement === 'feed'} />
      {placement === 'sidebar' && hasSubstantialContent(data.items) && <DiscoveryAd />}
      <Divider />
      <Pagination page={page} pages={data.pages} onChange={onPageChange} />
    </div>
  );
}
