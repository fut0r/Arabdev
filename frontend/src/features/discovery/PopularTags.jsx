import { ButtonBase, Skeleton, Stack } from '@/ui';

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { discoveryApi } from '@/api/misc';
import { ErrorState } from '@/components/common';
import { errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { displayFont } from '@/theme/typography';
export function usePopularTags() {
  return useQuery({
    queryKey: queryKeys.popularTags,
    queryFn: () => discoveryApi.popularTags(20),
    staleTime: 120_000,
  });
}

export function TagLinks({ topics }) {
  const { t } = useTranslation();
  return (
    <ul className="topic-list">
      {topics.map((tag) => (
        <li key={tag.slug}>
          <RouterLink to={'/tags/' + encodeURIComponent(tag.slug)}>
            <bdi>#{tag.slug}</bdi>
            <span aria-label={t('explore.postsCount', { count: tag.posts_count })}>{tag.posts_count}</span>
          </RouterLink>
        </li>
      ))}
    </ul>
  );
}

export function PopularTags({ limit = 10, compact = false }) {
  const { t } = useTranslation();
  const { data, isPending, error, refetch } = usePopularTags();
  if (error) return <ErrorState message={errorMessage(error, t)} onRetry={() => void refetch()} />;
  if (isPending) {
    return (
      <Stack spacing={1} className="u-px-16 u-pb-16">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={28} />
        ))}
      </Stack>
    );
  }
  const tags = (data ?? []).slice(0, limit);
  if (!tags.length) {
    return (
      <p data-color="text.secondary" className="ad-body2 u-px-16 u-pb-16">
        {t('explore.noTags')}
      </p>
    );
  }
  if (compact) return <TagLinks topics={tags} />;
  return (
    <ol className="u-list-style-none u-m-0 u-p-0 u-pb-8">
      {tags.map((tag, index) => (
        <li key={tag.slug}>
          <ButtonBase
            component={RouterLink}
            to={`/tags/${encodeURIComponent(tag.slug)}`}
            className="u-width-100pct u-justify-content-flex-start u-gap-12 u-px-16 u-py-8 u-text-align-start"
          >
            <span
              aria-hidden
              className="ad-body1 u-font-size-18 u-width-22"
              style={{ fontFamily: displayFont, color: index < 3 ? 'var(--ad-link)' : 'var(--ad-disabled)' }}
            >
              {index + 1}
            </span>
            <div className="u-min-width-0">
              <p dir="auto" className="ad-body1 ad-truncate u-font-weight-700">
                #{tag.slug}
              </p>
              <span className="ad-caption" data-color="text.secondary">
                {t('explore.postsCount', { count: tag.posts_count })}
              </span>
            </div>
          </ButtonBase>
        </li>
      ))}
    </ol>
  );
}
