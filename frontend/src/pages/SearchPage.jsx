import { Button, ButtonBase, Divider, Tab, Tabs, Icon } from '@/ui';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { errorMessage } from '@/api/errors';
import { discoveryApi } from '@/api/misc';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState, SectionHeading, Surface } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { PostListSkeleton } from '@/components/LoadingState';
import { Pagination } from '@/components/Pagination';
import { PostList } from '@/features/posts/PostList';
import { SearchBar } from '@/features/search/SearchBar';
import { UserCard } from '@/features/users/UserCard';
import { useDocumentTitle, usePageParam } from '@/hooks';
const TYPES = ['all', 'posts', 'users', 'tags'];
function TagRows({ tags }) {
  const { t } = useTranslation();
  return (
    <div>
      {tags.map((tag, index) => (
        <Fragment key={tag.slug}>
          {index > 0 && <Divider />}
          <ButtonBase
            component={RouterLink}
            to={`/tags/${encodeURIComponent(tag.slug)}`}
            className="u-width-100pct u-justify-content-space-between u-px-16 u-py-12"
          >
            <p className="ad-body1 u-font-weight-700" dir="auto">
              #{tag.slug}
            </p>
            <p className="ad-body2" data-color="text.secondary">
              {t('explore.postsCount', { count: tag.posts_count })}
            </p>
          </ButtonBase>
        </Fragment>
      ))}
    </div>
  );
}
function Group({ title, page, onViewAll, children }) {
  const { t } = useTranslation();
  if (!page || page.total === 0) return null;
  return (
    <section className="u-border-bottom-1 u-border-color-border">
      <SectionHeading
        action={
          page.total > page.items.length ? (
            <Button size="small" onClick={onViewAll}>
              {t('search.viewAll', { count: page.total })}
            </Button>
          ) : undefined
        }
      >
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}
export default function SearchPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = usePageParam();
  const q = (params.get('q') ?? '').trim();
  const requested = params.get('type');
  const type = requested && TYPES.includes(requested) ? requested : 'all';
  useDocumentTitle(q ? t('search.resultsFor', { query: q }) : t('search.title'));
  const query = useQuery({
    queryKey: queryKeys.search(q, type, page),
    queryFn: ({ signal }) => discoveryApi.search({ q, type, page }, signal),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });
  const setType = (next) => setParams(next === 'all' ? { q } : { q, type: next });
  const data = query.data;
  const noResults = data && !data.posts?.total && !data.users?.total && !data.tags?.total;
  const current = type === 'posts' ? data?.posts : type === 'users' ? data?.users : type === 'tags' ? data?.tags : null;
  return (
    <Surface>
      <div className="u-p-16 u-border-bottom-1 u-border-color-border">
        <h1 className="ad-h3 u-mb-12">{q ? t('search.resultsFor', { query: q }) : t('search.title')}</h1>
        <SearchBar key={q} initialQuery={q} autoFocus={!q} />
      </div>

      {!q ? (
        <EmptyState icon={<Icon name="search" />} title={t('search.startTitle')} description={t('search.startBody')} />
      ) : (
        <>
          <Tabs
            value={type}
            onChange={(_, value) => setType(value)}
            variant="scrollable"
            allowScrollButtonsMobile
            className="u-border-bottom-1 u-border-color-border u-px-8"
          >
            <Tab value="all" label={t('search.all')} />
            <Tab value="posts" label={t('search.posts')} />
            <Tab value="users" label={t('search.users')} />
            <Tab value="tags" label={t('search.tags')} />
          </Tabs>

          {query.isPending ? (
            <PostListSkeleton count={3} />
          ) : query.isError ? (
            <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
          ) : noResults || (type !== 'all' && !current?.total) ? (
            <EmptyState
              icon={<Icon name="search-minus" />}
              title={t('search.noResultsTitle', { query: q })}
              description={t('search.noResultsBody')}
            />
          ) : (
            <div style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
              {type === 'all' && data && (
                <>
                  <Group title={t('search.users')} page={data.users} onViewAll={() => setType('users')}>
                    {data.users?.items.map((user) => (
                      <UserCard key={user.id} user={user} dense />
                    ))}
                  </Group>
                  <Group title={t('search.tags')} page={data.tags} onViewAll={() => setType('tags')}>
                    <TagRows tags={data.tags?.items ?? []} />
                  </Group>
                  <Group title={t('search.posts')} page={data.posts} onViewAll={() => setType('posts')}>
                    <PostList posts={data.posts?.items ?? []} />
                  </Group>
                </>
              )}
              {type === 'posts' && data?.posts && <PostList posts={data.posts.items} />}
              {type === 'users' &&
                data?.users?.items.map((user, index) => (
                  <Fragment key={user.id}>
                    {index > 0 && <Divider />}
                    <UserCard user={user} />
                  </Fragment>
                ))}
              {type === 'tags' && data?.tags && <TagRows tags={data.tags.items} />}
              {current && (
                <>
                  <Divider />
                  <Pagination page={page} pages={current.pages} onChange={setPage} />
                </>
              )}
            </div>
          )}
        </>
      )}
    </Surface>
  );
}
